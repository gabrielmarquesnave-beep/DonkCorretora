/**
 * server.js — entrada do app
 */

require('dotenv').config();
const express    = require('express');
const cookieParser = require('cookie-parser');
const helmet     = require('helmet');
const http       = require('http');
const crypto     = require('crypto');
const path       = require('path');

const log            = require('./utils/logger');
const { generalLimiter } = require('./middleware/rateLimit');
const db             = require('./db/database');

const app  = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);

// CSP estrito permitindo só os domínios que realmente usamos
// fonts: Google Fonts; logos: CoinGecko, Clearbit, FlagCDN, WhatsApp; img/data; ws/wss próprio
// scriptSrcAttr: precisa de 'unsafe-inline' porque o front usa onclick="...", onsubmit="..." etc
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: [
        "'self'", 'data:', 'blob:',
        'https://assets.coingecko.com',
        'https://logo.clearbit.com',
        'https://flagcdn.com',
        'https://em-content.zobj.net',
        'https:', // libera qualquer outra imagem HTTPS (logos de novos ativos no futuro)
      ],
      connectSrc: ["'self'", 'wss:', 'ws:', 'https:'],
      frameSrc: ["'self'", 'https://wa.me'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: null, // mantém como veio (Render já é HTTPS)
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', generalLimiter);

// ── Rotas ──
app.use('/api', require('./routes/auth'));
app.use('/api', require('./routes/public'));
app.use('/api', require('./routes/news'));
app.use('/api', require('./routes/user'));
app.use('/api', require('./routes/assets'));
app.use('/api', require('./routes/trades'));
app.use('/api', require('./routes/deposits'));
app.use('/api', require('./routes/withdrawals'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/kyc'));

// ── Páginas ──
const PUB = path.join(__dirname, 'public');
const pg = (f) => (req, res) => res.sendFile(path.join(PUB, f));

app.get('/',             pg('index.html'));
app.get('/login',        pg('login.html'));
app.get('/register',     pg('register.html'));
app.get('/trade',        pg('trade.html'));
app.get('/deposit',      pg('deposit.html'));
app.get('/withdraw',     pg('withdraw.html'));
app.get('/profile',      pg('profile.html'));
app.get('/admin',        pg('admin.html'));
app.get('/support',      pg('support.html'));
app.get('/transparency', pg('transparency.html'));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Rota não encontrada' });
  res.sendFile(path.join(PUB, 'index.html'));
});

app.use((err, req, res, next) => {
  log.error('unhandled', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Erro interno' });
});

// ═══════════════════════════════════════════════════════
// WEBSOCKET — streaming de preços em tempo real
// Implementação nativa (sem lib extra)
// ═══════════════════════════════════════════════════════
const server = http.createServer(app);

// Tabela de preços vivos (atualizada a cada tick)
// Compartilhada com o routes/assets.js via app.locals
const prices = {};
app.locals.livePrices = prices;

function initPrices() {
  try {
    const assets = db.prepare('SELECT symbol, base_price FROM assets WHERE is_active = 1').all();
    for (const a of assets) {
      prices[a.symbol] = {
        price: a.base_price,
        base:  a.base_price,
        vel:   0,
      };
    }
    log.info('WS: preços inicializados para', Object.keys(prices).length, 'ativos');
  } catch (e) {
    log.error('initPrices', e.message);
  }
}
initPrices();

// Motor de preços: random walk suave (igual mercado real)
// Cada tick (150ms): variação MUITO pequena, com reversão à média forte
setInterval(() => {
  for (const s of Object.values(prices)) {
    // Volatilidade BAIXA: 0.008% por tick (~0.05% por segundo)
    const vol = s.base * 0.00008;
    const shock = (Math.random() - 0.5) * vol;
    // Reversão à média forte (puxa preço de volta pra base)
    const dist = s.base - s.price;
    const revert = dist * 0.002;
    // Suaviza velocidade (sem acúmulo brusco)
    s.vel = s.vel * 0.88 + shock + revert;
    // Clamp da velocidade pra evitar spikes
    const maxVel = s.base * 0.00015;
    if (s.vel > maxVel) s.vel = maxVel;
    if (s.vel < -maxVel) s.vel = -maxVel;
    s.price = s.price + s.vel;
    // Clamp do preço (não pode sair de ±2% da base — anti-spike)
    const minP = s.base * 0.98, maxP = s.base * 1.02;
    if (s.price < minP) s.price = minP;
    if (s.price > maxP) s.price = maxP;
  }
}, 150);

// Clients WebSocket
const clients = new Set();
const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

server.on('upgrade', (req, socket) => {
  try {
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }

    const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const client = { socket, symbols: new Set(), ok: true };
    clients.add(client);

    socket.on('data', buf => {
      try {
        const txt = decodeFrame(buf);
        if (!txt) return;
        const msg = JSON.parse(txt);
        if (msg.type === 'subscribe' && Array.isArray(msg.symbols)) {
          client.symbols = new Set(msg.symbols);
        }
      } catch {}
    });

    const cleanup = () => { client.ok = false; clients.delete(client); };
    socket.on('close', cleanup);
    socket.on('error', cleanup);

  } catch (e) {
    log.error('ws upgrade', e.message);
    try { socket.destroy(); } catch {}
  }
});

// Broadcast 180ms
setInterval(() => {
  if (!clients.size) return;
  for (const c of clients) {
    if (!c.ok || !c.symbols.size) continue;
    const out = {};
    for (const sym of c.symbols) {
      const s = prices[sym];
      if (!s) continue;
      const dec = s.base >= 1000 ? 2 : s.base >= 1 ? 4 : 6;
      out[sym] = parseFloat(s.price.toFixed(dec));
    }
    try {
      wsWrite(c.socket, JSON.stringify({ type: 'tick', prices: out, ts: Date.now() }));
    } catch { c.ok = false; clients.delete(c); }
  }
}, 180);

function wsWrite(socket, text) {
  const p = Buffer.from(text, 'utf8');
  const n = p.length;
  const h = n <= 125 ? Buffer.from([0x81, n])
          : n <= 65535 ? (() => { const b=Buffer.alloc(4); b[0]=0x81; b[1]=126; b.writeUInt16BE(n,2); return b; })()
          : (() => { const b=Buffer.alloc(10); b[0]=0x81; b[1]=127; b.writeBigUInt64BE(BigInt(n),2); return b; })();
  try { socket.write(Buffer.concat([h, p])); } catch {}
}

function decodeFrame(buf) {
  try {
    const masked = !!(buf[1] & 0x80);
    let len = buf[1] & 0x7f, off = 2;
    if (len === 126) { len = buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { len = Number(buf.readBigUInt64BE(2)); off = 10; }
    let data;
    if (masked) {
      const mask = buf.slice(off, off+4); off += 4;
      data = Buffer.alloc(len);
      for (let i=0;i<len;i++) data[i] = buf[off+i] ^ mask[i%4];
    } else { data = buf.slice(off, off+len); }
    return data.toString('utf8');
  } catch { return null; }
}

server.listen(PORT, () => {
  log.info('Donk Broker em http://localhost:' + PORT);
  log.info('WebSocket ativo em ws://localhost:' + PORT);
});
