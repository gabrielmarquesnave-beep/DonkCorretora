/**
 * services/news.js — Agregador de notícias confiáveis (Brasil)
 *
 * Estratégia:
 * 1. Tenta NewsAPI (precisa de NEWSAPI_KEY no .env)
 * 2. Cache em memória 10 minutos (não estoura a cota de 100/dia do free)
 * 3. Fallback RSS quando NewsAPI falhar/sem chave → G1, InfoMoney, Valor, BBC
 * 4. Filtra apenas domínios confiáveis (anti fake-news)
 *
 * Endpoints expostos via routes/news.js:
 *   GET /api/news/market   → financeiro (cripto, bolsa, dólar, Fed)
 *   GET /api/news/brasil   → política / atualidades nacionais
 */

const https = require('https');

// ── FONTES CONFIÁVEIS (whitelist) ────────────────────────────
const TRUSTED_DOMAINS = [
  'g1.globo.com', 'globo.com', 'valor.globo.com',
  'folha.uol.com.br', 'uol.com.br',
  'estadao.com.br', 'einvestidor.estadao.com.br',
  'infomoney.com.br', 'bbc.com', 'bbc.co.uk',
  'cnnbrasil.com.br', 'reuters.com',
  'agenciabrasil.ebc.com.br', 'gov.br',
  'cointelegraph.com.br', 'livecoins.com.br',
  'bloomberglinea.com', 'exame.com',
  'oglobo.globo.com', 'veja.abril.com.br',
];

const RSS_FEEDS_MARKET = [
  { name: 'InfoMoney', url: 'https://www.infomoney.com.br/feed/', logo: 'I' },
  { name: 'Valor', url: 'https://valor.globo.com/rss/feed/financas.xml', logo: 'V' },
  { name: 'G1 Economia', url: 'https://g1.globo.com/rss/g1/economia/', logo: 'G' },
  { name: 'CoinTelegraph BR', url: 'https://cointelegraph.com.br/rss', logo: 'C' },
  { name: 'Livecoins', url: 'https://livecoins.com.br/feed/', logo: 'L' },
];

const RSS_FEEDS_BRASIL = [
  { name: 'G1 Política', url: 'https://g1.globo.com/rss/g1/politica/', logo: 'G' },
  { name: 'G1 Brasil', url: 'https://g1.globo.com/rss/g1/brasil/', logo: 'G' },
  { name: 'BBC Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml', logo: 'B' },
  { name: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml', logo: 'A' },
];

// ── CACHE EM MEMÓRIA ─────────────────────────────────────────
const cache = {
  market: { data: [], ts: 0 },
  brasil: { data: [], ts: 0 },
};
const CACHE_TTL = 10 * 60 * 1000; // 10 minutos
const REFRESH_GAP = 60 * 1000; // mínimo de 60s entre tentativas se a anterior falhou

let lastAttempt = { market: 0, brasil: 0 };

// ── HELPERS HTTP ─────────────────────────────────────────────
function httpGet(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'DonkBroker/1.0 (+https://donk.com)',
        'Accept': 'application/json, application/xml, text/xml, */*',
      },
      timeout: timeoutMs,
    }, (res) => {
      // Segue redirect simples
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(httpGet(res.headers.location, timeoutMs));
      }
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

// ── PARSER RSS (regex, sem libs externas) ────────────────────
function parseRss(xml, sourceName, sourceLogo) {
  const items = [];
  const itemRegex = /<item[\s\S]*?>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 15) {
    const block = match[1];
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link');
    const pubDate = extractTag(block, 'pubDate');
    const description = extractTag(block, 'description');
    if (title && link) {
      const ts = pubDate ? new Date(pubDate).getTime() : Date.now();
      if (isNaN(ts)) continue;
      items.push({
        title: cleanText(title),
        url: link.trim(),
        source: sourceName,
        logo: sourceLogo,
        published_at: ts,
        snippet: cleanText(description).slice(0, 140),
      });
    }
  }
  return items;
}

function extractTag(block, tag) {
  // Pega CDATA ou texto puro
  const cdataRe = new RegExp(`<${tag}[^>]*?>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i');
  const plainRe = new RegExp(`<${tag}[^>]*?>([\\s\\S]*?)</${tag}>`, 'i');
  const cd = block.match(cdataRe);
  if (cd) return cd[1];
  const pl = block.match(plainRe);
  if (pl) return pl[1];
  return null;
}

function cleanText(s) {
  if (!s) return '';
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&(\w+);/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTrusted(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    return TRUSTED_DOMAINS.some(d => host === d || host.endsWith('.' + d));
  } catch { return false; }
}

// ── NEWSAPI (com chave) ──────────────────────────────────────
async function fetchNewsAPI(category) {
  const key = process.env.NEWSAPI_KEY;
  if (!key) return null;

  // Query diferente por categoria
  let url;
  if (category === 'market') {
    url = `https://newsapi.org/v2/everything?` +
          `q=(bitcoin OR criptomoeda OR bolsa OR dolar OR ibovespa OR "Banco Central" OR Fed)` +
          `&language=pt&sortBy=publishedAt&pageSize=20` +
          `&apiKey=${encodeURIComponent(key)}`;
  } else {
    url = `https://newsapi.org/v2/top-headlines?` +
          `country=br&pageSize=20&apiKey=${encodeURIComponent(key)}`;
  }

  try {
    const r = await httpGet(url, 8000);
    if (r.status !== 200) return null;
    const data = JSON.parse(r.body);
    if (data.status !== 'ok' || !Array.isArray(data.articles)) return null;

    const items = data.articles
      .filter(a => a.title && a.url && isTrusted(a.url))
      .map(a => ({
        title: cleanText(a.title),
        url: a.url,
        source: a.source?.name || 'Notícia',
        logo: (a.source?.name || '?').charAt(0).toUpperCase(),
        published_at: new Date(a.publishedAt).getTime() || Date.now(),
        snippet: cleanText(a.description || '').slice(0, 140),
      }))
      .filter(a => !isNaN(a.published_at));

    return items.length ? items : null;
  } catch (err) {
    console.warn('[news] NewsAPI falhou:', err.message);
    return null;
  }
}

// ── RSS FALLBACK ─────────────────────────────────────────────
async function fetchRSSGroup(feeds) {
  const all = [];
  await Promise.all(feeds.map(async (feed) => {
    try {
      const r = await httpGet(feed.url, 6000);
      if (r.status !== 200) return;
      const items = parseRss(r.body, feed.name, feed.logo);
      for (const it of items) {
        if (isTrusted(it.url)) all.push(it);
      }
    } catch (err) {
      // silencioso — outro feed pode dar certo
    }
  }));
  // ordena por data, dedup por título
  const seen = new Set();
  return all
    .filter(a => {
      const k = a.title.toLowerCase().slice(0, 60);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.published_at - a.published_at)
    .slice(0, 20);
}

// ── API PÚBLICA ──────────────────────────────────────────────
async function getNews(category) {
  if (!['market', 'brasil'].includes(category)) category = 'market';

  const now = Date.now();
  const cached = cache[category];

  // Cache válido → retorna direto
  if (cached.data.length && (now - cached.ts) < CACHE_TTL) {
    return cached.data;
  }

  // Throttle: se a última tentativa falhou recentemente, devolve cache stale
  if ((now - lastAttempt[category]) < REFRESH_GAP && cached.data.length) {
    return cached.data;
  }
  lastAttempt[category] = now;

  // 1) Tenta NewsAPI
  let items = await fetchNewsAPI(category);

  // 2) Fallback RSS
  if (!items || !items.length) {
    const feeds = category === 'market' ? RSS_FEEDS_MARKET : RSS_FEEDS_BRASIL;
    items = await fetchRSSGroup(feeds);
  }

  if (items && items.length) {
    cache[category] = { data: items, ts: now };
    return items;
  }

  // 3) Se tudo falhou e tem cache antigo, devolve mesmo expirado
  if (cached.data.length) return cached.data;

  return [];
}

module.exports = { getNews };
