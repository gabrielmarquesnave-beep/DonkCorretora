/**
 * db/database.js — Schema SQLite + seed de ativos v2
 *
 * icons: URLs de imagem PNG (logos reais via CDNs públicos gratuitos)
 * Nomes OTC sem "OTC" no display — só a categoria identifica
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname);
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const dbPath = path.join(DB_DIR, 'donk.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ────────────────────────────────────────────
// SCHEMA
// ────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password TEXT NOT NULL,
    balance_real REAL DEFAULT 0,
    balance_demo REAL DEFAULT 50000,
    account_type TEXT DEFAULT 'starter',
    is_demo INTEGER DEFAULT 1,
    is_admin INTEGER DEFAULT 0,
    is_blocked INTEGER DEFAULT 0,
    kyc_status TEXT DEFAULT 'unverified',
    kyc_doc_path TEXT,
    kyc_selfie_path TEXT,
    photo_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME
  );

  CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    asset TEXT NOT NULL,
    direction TEXT NOT NULL CHECK(direction IN ('call','put')),
    amount REAL NOT NULL,
    duration INTEGER NOT NULL,
    entry_price REAL NOT NULL,
    exit_price REAL,
    payout_percent REAL DEFAULT 92,
    result TEXT CHECK(result IN ('win','loss','pending','expired')) DEFAULT 'pending',
    profit REAL DEFAULT 0,
    is_demo INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    base_price REAL NOT NULL,
    payout REAL DEFAULT 92,
    is_active INTEGER DEFAULT 1,
    is_tradeable INTEGER DEFAULT 1,
    closed_reason TEXT,
    icon TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS deposits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    method TEXT DEFAULT 'pix_static',
    status TEXT DEFAULT 'awaiting_payment',
    asaas_charge_id TEXT,
    pix_qr_code TEXT,
    pix_copy_paste TEXT,
    user_note TEXT,
    admin_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    confirmed_at DATETIME,
    paid_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    fee REAL DEFAULT 2,
    net_amount REAL NOT NULL,
    pix_key TEXT NOT NULL,
    pix_key_type TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    admin_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id INTEGER,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (admin_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id);
  CREATE INDEX IF NOT EXISTS idx_trades_result ON trades(result);
  CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id);
  CREATE INDEX IF NOT EXISTS idx_deposits_status ON deposits(status);
  CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id);
  CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);
`);

// ────────────────────────────────────────────
// MIGRAÇÕES SEGURAS
// ────────────────────────────────────────────
function safeAddColumn(table, col, def) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.find(c => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  } catch {}
}
safeAddColumn('users', 'is_admin', 'INTEGER DEFAULT 0');
safeAddColumn('users', 'is_blocked', 'INTEGER DEFAULT 0');
safeAddColumn('users', 'kyc_status', "TEXT DEFAULT 'unverified'");
safeAddColumn('users', 'kyc_doc_path', 'TEXT');
safeAddColumn('users', 'kyc_selfie_path', 'TEXT');
safeAddColumn('users', 'photo_url', 'TEXT');
safeAddColumn('assets', 'is_tradeable', 'INTEGER DEFAULT 1');
safeAddColumn('assets', 'closed_reason', 'TEXT');

// ────────────────────────────────────────────
// HELPERS DE ÍCONE
// Usa o serviço gratuito do TradingView, CoinGecko, e crypto-logos
// ────────────────────────────────────────────
// Logos de cripto: CoinGecko com hash correto (URLs reais que funcionam)
const CRYPTO_LOGOS = {
  'BTC':   'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
  'ETH':   'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
  'SOL':   'https://assets.coingecko.com/coins/images/4128/large/solana.png',
  'BNB':   'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
  'XRP':   'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
  'ADA':   'https://assets.coingecko.com/coins/images/975/large/cardano.png',
  'DOGE':  'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
  'DOT':   'https://assets.coingecko.com/coins/images/12171/large/polkadot.png',
  'AVAX':  'https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png',
  'MATIC': 'https://assets.coingecko.com/coins/images/4713/large/polygon.png',
  'LTC':   'https://assets.coingecko.com/coins/images/2/large/litecoin.png',
  'LINK':  'https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png',
};
function cgIcon(sym) {
  return CRYPTO_LOGOS[sym] || '';
}
// Logos de ações: logo.clearbit.com (gratuito, funciona bem)
function cbIcon(domain) {
  return `https://logo.clearbit.com/${domain}`;
}
// Bandeiras de países (forex)
function flagIcon(code) {
  return `https://flagcdn.com/w80/${code.toLowerCase()}.png`;
}

// ────────────────────────────────────────────
// SEED DE ATIVOS
// ────────────────────────────────────────────
const count = db.prepare('SELECT COUNT(*) as c FROM assets').get();

if (count.c === 0) {
  const ins = db.prepare(
    'INSERT INTO assets (symbol, name, category, base_price, payout, is_tradeable, closed_reason, icon) VALUES (?,?,?,?,?,?,?,?)'
  );
  const C = 'Mercado Fechado — Abre Segunda 09:00';

  const items = [
    // ══════ CRYPTO (24/7, operáveis) ══════
    // symbol, name, cat, price, payout, tradeable, closed, icon
    ['BTC/USD','Bitcoin',          'crypto', 68420,  93, 1, null, cgIcon('BTC')],
    ['ETH/USD','Ethereum',         'crypto',  3824,  92, 1, null, cgIcon('ETH')],
    ['SOL/USD','Solana',           'crypto', 142.5,  91, 1, null, cgIcon('SOL')],
    ['BNB/USD','Binance Coin',     'crypto', 605.2,  90, 1, null, cgIcon('BNB')],
    ['XRP/USD','Ripple',           'crypto',  0.524, 89, 1, null, cgIcon('XRP')],
    ['ADA/USD','Cardano',          'crypto',  0.452, 88, 1, null, cgIcon('ADA')],
    ['DOGE/USD','Dogecoin',        'crypto',  0.158, 87, 1, null, cgIcon('DOGE')],
    ['DOT/USD','Polkadot',         'crypto',  7.25,  88, 1, null, cgIcon('DOT')],
    ['AVAX/USD','Avalanche',       'crypto',  35.8,  89, 1, null, cgIcon('AVAX')],
    ['MATIC/USD','Polygon',        'crypto',  0.712, 87, 1, null, cgIcon('MATIC')],
    ['LTC/USD','Litecoin',         'crypto',  85.4,  88, 1, null, cgIcon('LTC')],
    ['LINK/USD','Chainlink',       'crypto',  14.2,  88, 1, null, cgIcon('LINK')],

    // ══════ OTC (24/7, operáveis) — sem "OTC" no nome ══════
    ['EUR/USD-OTC','Euro / Dólar',    'otc', 1.0854, 92, 1, null, flagIcon('eu')],
    ['GBP/USD-OTC','Libra / Dólar',   'otc', 1.2710, 90, 1, null, flagIcon('gb')],
    ['USD/JPY-OTC','Dólar / Iene',    'otc', 154.82, 91, 1, null, flagIcon('jp')],
    ['AUD/USD-OTC','Dólar AU / Dólar','otc', 0.6543, 90, 1, null, flagIcon('au')],
    ['USD/CAD-OTC','Dólar / CAD',     'otc', 1.3642, 89, 1, null, flagIcon('ca')],
    ['USD/CHF-OTC','Dólar / Franco',  'otc', 0.8823, 88, 1, null, flagIcon('ch')],
    ['USD/BRL-OTC','Dólar / Real',    'otc', 5.4250, 94, 1, null, flagIcon('br')],
    ['EUR/BRL-OTC','Euro / Real',     'otc', 5.8920, 92, 1, null, flagIcon('br')],
    ['GBP/BRL-OTC','Libra / Real',    'otc', 6.8920, 91, 1, null, flagIcon('br')],
    ['BRL/JPY-OTC','Real / Iene',     'otc', 28.530, 89, 1, null, flagIcon('br')],
    ['NZD/USD-OTC','Dólar NZ / Dólar','otc', 0.6012, 88, 1, null, flagIcon('nz')],
    ['EUR/GBP-OTC','Euro / Libra',    'otc', 0.8540, 87, 1, null, flagIcon('eu')],
    ['EUR/JPY-OTC','Euro / Iene',     'otc', 168.05, 89, 1, null, flagIcon('eu')],
    ['GBP/JPY-OTC','Libra / Iene',    'otc', 196.72, 88, 1, null, flagIcon('gb')],
    ['BTC-OTC',   'Bitcoin',          'otc', 68500,  93, 1, null, cgIcon('BTC')],
    ['ETH-OTC',   'Ethereum',         'otc', 3830,   92, 1, null, cgIcon('ETH')],
    ['SOL-OTC',   'Solana',           'otc', 142.6,  91, 1, null, cgIcon('SOL')],
    ['GOLD-OTC',  'Ouro',             'otc', 2345.8, 93, 1, null, 'https://em-content.zobj.net/source/google/350/direct-hit_1f3af.png'],
    ['SILVER-OTC','Prata',            'otc', 27.92,  90, 1, null, 'https://em-content.zobj.net/source/google/350/2nd-place-medal_1f948.png'],
    ['OIL-OTC',   'Petróleo WTI',     'otc', 78.45,  91, 1, null, 'https://em-content.zobj.net/source/google/350/droplet_1f4a7.png'],

    // ══════ AÇÕES OTC (24/7 abertas) — disponíveis fora de horário ══════
    ['AAPL-OTC','Apple',     'stocks_otc', 198.52, 89, 1, null, cbIcon('apple.com')],
    ['TSLA-OTC','Tesla',     'stocks_otc', 245.30, 90, 1, null, cbIcon('tesla.com')],
    ['GOOGL-OTC','Google',   'stocks_otc', 176.40, 88, 1, null, cbIcon('google.com')],
    ['AMZN-OTC','Amazon',    'stocks_otc', 185.60, 89, 1, null, cbIcon('amazon.com')],
    ['MSFT-OTC','Microsoft', 'stocks_otc', 420.15, 88, 1, null, cbIcon('microsoft.com')],
    ['META-OTC','Meta',      'stocks_otc', 505.30, 87, 1, null, cbIcon('meta.com')],
    ['NVDA-OTC','Nvidia',    'stocks_otc', 875.20, 91, 1, null, cbIcon('nvidia.com')],
    ['NFLX-OTC','Netflix',   'stocks_otc', 628.10, 87, 1, null, cbIcon('netflix.com')],
    ['COIN-OTC','Coinbase',  'stocks_otc', 215.30, 89, 1, null, cbIcon('coinbase.com')],
    ['SPOT-OTC','Spotify',   'stocks_otc', 298.70, 88, 1, null, cbIcon('spotify.com')],
    ['UBER-OTC','Uber',      'stocks_otc', 74.50,  87, 1, null, cbIcon('uber.com')],
    ['BABA-OTC','Alibaba',   'stocks_otc', 82.40,  87, 1, null, cbIcon('alibaba.com')],

    // ══════ ÍNDICES OTC (24/7 abertos) ══════
    ['SPX500-OTC','S&P 500 OTC',  'indices_otc', 5320.45, 90, 1, null, 'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['NAS100-OTC','Nasdaq 100',   'indices_otc',18750.20, 91, 1, null, 'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['IBOV-OTC',  'Ibovespa OTC', 'indices_otc',128450.0, 89, 1, null, flagIcon('br')],

    // ══════ FOREX (fechado) ══════
    ['EUR/USD','Euro / Dólar',        'forex', 1.0854, 92, 0, C, flagIcon('eu')],
    ['GBP/USD','Libra / Dólar',       'forex', 1.2710, 90, 0, C, flagIcon('gb')],
    ['USD/JPY','Dólar / Iene',        'forex', 154.82, 91, 0, C, flagIcon('jp')],
    ['USD/BRL','Dólar / Real',        'forex', 5.4250, 94, 0, C, flagIcon('br')],
    ['EUR/BRL','Euro / Real',         'forex', 5.8920, 92, 0, C, flagIcon('br')],
    ['AUD/USD','Dólar AU / Dólar',    'forex', 0.6543, 90, 0, C, flagIcon('au')],
    ['USD/CAD','Dólar / CAD',         'forex', 1.3642, 89, 0, C, flagIcon('ca')],
    ['EUR/GBP','Euro / Libra',        'forex', 0.8540, 88, 0, C, flagIcon('eu')],
    ['NZD/USD','Dólar NZ / Dólar',    'forex', 0.6012, 87, 0, C, flagIcon('nz')],
    ['USD/CHF','Dólar / Franco',      'forex', 0.8823, 90, 0, C, flagIcon('ch')],
    ['EUR/JPY','Euro / Iene',         'forex', 168.05, 89, 0, C, flagIcon('eu')],
    ['GBP/JPY','Libra / Iene',        'forex', 196.72, 88, 0, C, flagIcon('gb')],

    // ══════ AÇÕES (fechado) — logos reais via Clearbit ══════
    ['AAPL',  'Apple',      'stocks', 198.52, 90, 0, C, cbIcon('apple.com')],
    ['TSLA',  'Tesla',      'stocks', 245.30, 91, 0, C, cbIcon('tesla.com')],
    ['GOOGL', 'Google',     'stocks', 176.40, 89, 0, C, cbIcon('google.com')],
    ['AMZN',  'Amazon',     'stocks', 185.60, 90, 0, C, cbIcon('amazon.com')],
    ['MSFT',  'Microsoft',  'stocks', 420.15, 89, 0, C, cbIcon('microsoft.com')],
    ['META',  'Meta',       'stocks', 505.30, 88, 0, C, cbIcon('meta.com')],
    ['NVDA',  'Nvidia',     'stocks', 875.20, 92, 0, C, cbIcon('nvidia.com')],
    ['NFLX',  'Netflix',    'stocks', 628.10, 88, 0, C, cbIcon('netflix.com')],
    ['DIS',   'Disney',     'stocks', 112.40, 88, 0, C, cbIcon('disney.com')],
    ['NKE',   'Nike',       'stocks', 94.80,  88, 0, C, cbIcon('nike.com')],
    ['KO',    'Coca-Cola',  'stocks', 63.20,  87, 0, C, cbIcon('coca-cola.com')],
    ['MCD',   'McDonald\'s','stocks', 292.50, 88, 0, C, cbIcon('mcdonalds.com')],
    ['VOW',   'Volkswagen', 'stocks', 118.40, 87, 0, C, cbIcon('volkswagenag.com')],
    ['GM',    'General Motors','stocks',48.90,87, 0, C, cbIcon('gm.com')],
    ['BMW',   'BMW',        'stocks', 98.70,  87, 0, C, cbIcon('bmw.com')],
    ['BABA',  'Alibaba',    'stocks', 82.40,  88, 0, C, cbIcon('alibaba.com')],
    ['PYPL',  'PayPal',     'stocks', 64.30,  88, 0, C, cbIcon('paypal.com')],
    ['UBER',  'Uber',       'stocks', 74.50,  88, 0, C, cbIcon('uber.com')],
    ['SPOT',  'Spotify',    'stocks', 298.70, 89, 0, C, cbIcon('spotify.com')],
    ['COIN',  'Coinbase',   'stocks', 215.30, 90, 0, C, cbIcon('coinbase.com')],

    // ══════ ÍNDICES (fechado) ══════
    ['SPX500', 'S&P 500',    'indices', 5320.45, 91, 0, C, 'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['NAS100', 'Nasdaq 100', 'indices',18750.20, 92, 0, C, 'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['DJI30',  'Dow Jones',  'indices',39280.50, 90, 0, C, 'https://em-content.zobj.net/source/google/350/bank_1f3e6.png'],
    ['FTSE100','FTSE 100',   'indices', 8280.30, 88, 0, C, flagIcon('gb')],
    ['DAX40',  'DAX 40',     'indices',18520.60, 89, 0, C, flagIcon('de')],
    ['IBOV',   'Ibovespa',   'indices',128450.0, 88, 0, C, flagIcon('br')],

    // ══════ COMMODITIES (fechado) ══════
    ['GOLD',  'Ouro',         'commodities', 2345.80, 93, 0, C, 'https://em-content.zobj.net/source/google/350/1st-place-medal_1f947.png'],
    ['SILVER','Prata',        'commodities',   27.92, 90, 0, C, 'https://em-content.zobj.net/source/google/350/2nd-place-medal_1f948.png'],
    ['OIL',   'Petróleo WTI', 'commodities',   78.45, 91, 0, C, 'https://em-content.zobj.net/source/google/350/droplet_1f4a7.png'],
    ['NATGAS','Gás Natural',  'commodities',    2.34, 88, 0, C, 'https://em-content.zobj.net/source/google/350/fire_1f525.png'],
    ['COPPER','Cobre',        'commodities',    4.52, 87, 0, C, 'https://em-content.zobj.net/source/google/350/brown-circle_1f7e4.png'],
  ];

  const tx = db.transaction(arr => { for (const a of arr) ins.run(...a); });
  tx(items);
  const trad = items.filter(i => i[5]).length;
  console.log(`✅ ${items.length} ativos carregados (${trad} operáveis)`);

} else {
  // ── Banco existente: sincronizar is_tradeable ──
  const C = 'Mercado Fechado — Abre Segunda 09:00';
  db.prepare(`UPDATE assets SET is_tradeable=0, closed_reason=? WHERE category NOT IN ('crypto','otc','stocks_otc','indices_otc')`).run(C);
  db.prepare(`UPDATE assets SET is_tradeable=1, closed_reason=NULL WHERE category IN ('crypto','otc','stocks_otc','indices_otc')`).run();

  // ── Atualizar ícones pra URLs de imagem (migração dos emojis) ──
  const iconMap = {
    'BTC/USD':    'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
    'ETH/USD':    'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
    'SOL/USD':    'https://assets.coingecko.com/coins/images/4128/large/solana.png',
    'BNB/USD':    'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
    'XRP/USD':    'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
    'ADA/USD':    'https://assets.coingecko.com/coins/images/975/large/cardano.png',
    'DOGE/USD':   'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
    'DOT/USD':    'https://assets.coingecko.com/coins/images/12171/large/polkadot.png',
    'AVAX/USD':   'https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png',
    'MATIC/USD':  'https://assets.coingecko.com/coins/images/4713/large/polygon.png',
    'AAPL':  'https://logo.clearbit.com/apple.com',
    'TSLA':  'https://logo.clearbit.com/tesla.com',
    'GOOGL': 'https://logo.clearbit.com/google.com',
    'AMZN':  'https://logo.clearbit.com/amazon.com',
    'MSFT':  'https://logo.clearbit.com/microsoft.com',
    'META':  'https://logo.clearbit.com/meta.com',
    'NVDA':  'https://logo.clearbit.com/nvidia.com',
    'NFLX':  'https://logo.clearbit.com/netflix.com',
  };
  const upd = db.prepare('UPDATE assets SET icon=? WHERE symbol=? AND (icon IS NULL OR icon=? OR LENGTH(icon)<=4)');
  for (const [sym, url] of Object.entries(iconMap)) {
    const old = db.prepare('SELECT icon FROM assets WHERE symbol=?').get(sym);
    if (old) upd.run(url, sym, old.icon);
  }

  // ── Inserir novos ativos que podem não existir ──
  const C2 = 'Mercado Fechado — Abre Segunda 09:00';
  const insNew = db.prepare('INSERT OR IGNORE INTO assets (symbol,name,category,base_price,payout,is_tradeable,closed_reason,icon) VALUES (?,?,?,?,?,?,?,?)');
  const novos = [
    ['LTC/USD','Litecoin','crypto',85.4,88,1,null,'https://assets.coingecko.com/coins/images/2/large/litecoin.png'],
    ['LINK/USD','Chainlink','crypto',14.2,88,1,null,'https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png'],
    ['EUR/USD-OTC','Euro / Dólar','otc',1.0854,92,1,null,'https://flagcdn.com/w40/eu.png'],
    ['GBP/USD-OTC','Libra / Dólar','otc',1.2710,90,1,null,'https://flagcdn.com/w40/gb.png'],
    ['USD/JPY-OTC','Dólar / Iene','otc',154.82,91,1,null,'https://flagcdn.com/w40/jp.png'],
    ['AUD/USD-OTC','Dólar AU / Dólar','otc',0.6543,90,1,null,'https://flagcdn.com/w40/au.png'],
    ['USD/CAD-OTC','Dólar / CAD','otc',1.3642,89,1,null,'https://flagcdn.com/w40/ca.png'],
    ['USD/CHF-OTC','Dólar / Franco','otc',0.8823,88,1,null,'https://flagcdn.com/w40/ch.png'],
    ['USD/BRL-OTC','Dólar / Real','otc',5.4250,94,1,null,'https://flagcdn.com/w40/br.png'],
    ['EUR/BRL-OTC','Euro / Real','otc',5.8920,92,1,null,'https://flagcdn.com/w40/br.png'],
    ['GBP/BRL-OTC','Libra / Real','otc',6.8920,91,1,null,'https://flagcdn.com/w40/br.png'],
    ['BRL/JPY-OTC','Real / Iene','otc',28.530,89,1,null,'https://flagcdn.com/w40/br.png'],
    ['NZD/USD-OTC','Dólar NZ / Dólar','otc',0.6012,88,1,null,'https://flagcdn.com/w40/nz.png'],
    ['EUR/GBP-OTC','Euro / Libra','otc',0.8540,87,1,null,'https://flagcdn.com/w40/eu.png'],
    ['EUR/JPY-OTC','Euro / Iene','otc',168.05,89,1,null,'https://flagcdn.com/w40/eu.png'],
    ['GBP/JPY-OTC','Libra / Iene','otc',196.72,88,1,null,'https://flagcdn.com/w40/gb.png'],
    ['BTC-OTC','Bitcoin','otc',68500,93,1,null,'https://assets.coingecko.com/coins/images/1/large/bitcoin.png'],
    ['ETH-OTC','Ethereum','otc',3830,92,1,null,'https://assets.coingecko.com/coins/images/279/large/ethereum.png'],
    ['SOL-OTC','Solana','otc',142.6,91,1,null,'https://assets.coingecko.com/coins/images/4128/large/solana.png'],
    ['GOLD-OTC','Ouro','otc',2345.8,93,1,null,'https://em-content.zobj.net/source/google/350/direct-hit_1f3af.png'],
    ['SILVER-OTC','Prata','otc',27.92,90,1,null,'https://em-content.zobj.net/source/google/350/2nd-place-medal_1f948.png'],
    ['OIL-OTC','Petróleo WTI','otc',78.45,91,1,null,'https://em-content.zobj.net/source/google/350/droplet_1f4a7.png'],
    // Ações OTC (abertas)
    ['AAPL-OTC','Apple','stocks_otc',198.52,89,1,null,'https://logo.clearbit.com/apple.com'],
    ['TSLA-OTC','Tesla','stocks_otc',245.30,90,1,null,'https://logo.clearbit.com/tesla.com'],
    ['GOOGL-OTC','Google','stocks_otc',176.40,88,1,null,'https://logo.clearbit.com/google.com'],
    ['AMZN-OTC','Amazon','stocks_otc',185.60,89,1,null,'https://logo.clearbit.com/amazon.com'],
    ['MSFT-OTC','Microsoft','stocks_otc',420.15,88,1,null,'https://logo.clearbit.com/microsoft.com'],
    ['META-OTC','Meta','stocks_otc',505.30,87,1,null,'https://logo.clearbit.com/meta.com'],
    ['NVDA-OTC','Nvidia','stocks_otc',875.20,91,1,null,'https://logo.clearbit.com/nvidia.com'],
    ['NFLX-OTC','Netflix','stocks_otc',628.10,87,1,null,'https://logo.clearbit.com/netflix.com'],
    ['COIN-OTC','Coinbase','stocks_otc',215.30,89,1,null,'https://logo.clearbit.com/coinbase.com'],
    ['SPOT-OTC','Spotify','stocks_otc',298.70,88,1,null,'https://logo.clearbit.com/spotify.com'],
    ['UBER-OTC','Uber','stocks_otc',74.50,87,1,null,'https://logo.clearbit.com/uber.com'],
    ['BABA-OTC','Alibaba','stocks_otc',82.40,87,1,null,'https://logo.clearbit.com/alibaba.com'],
    // Índices OTC
    ['SPX500-OTC','S&P 500 OTC','indices_otc',5320.45,90,1,null,'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['NAS100-OTC','Nasdaq 100','indices_otc',18750.20,91,1,null,'https://em-content.zobj.net/source/google/350/chart-increasing_1f4c8.png'],
    ['IBOV-OTC','Ibovespa OTC','indices_otc',128450.0,89,1,null,'https://flagcdn.com/w40/br.png'],
    // Forex Brasil fechado
    ['USD/BRL','Dólar / Real','forex',5.4250,94,0,C2,'https://flagcdn.com/w40/br.png'],
    ['EUR/BRL','Euro / Real','forex',5.8920,92,0,C2,'https://flagcdn.com/w40/br.png'],
    // Ações tradicionais
    ['DIS',  'Disney',   'stocks',112.40,88,0,C2,'https://logo.clearbit.com/disney.com'],
    ['NKE',  'Nike',     'stocks', 94.80,88,0,C2,'https://logo.clearbit.com/nike.com'],
    ['KO',   'Coca-Cola','stocks', 63.20,87,0,C2,'https://logo.clearbit.com/coca-cola.com'],
    ['MCD',  "McDonald's",'stocks',292.50,88,0,C2,'https://logo.clearbit.com/mcdonalds.com'],
    ['VOW',  'Volkswagen','stocks',118.40,87,0,C2,'https://logo.clearbit.com/volkswagenag.com'],
    ['GM',   'General Motors','stocks',48.90,87,0,C2,'https://logo.clearbit.com/gm.com'],
    ['BMW',  'BMW',      'stocks', 98.70,87,0,C2,'https://logo.clearbit.com/bmw.com'],
    ['BABA', 'Alibaba',  'stocks', 82.40,88,0,C2,'https://logo.clearbit.com/alibaba.com'],
    ['PYPL', 'PayPal',   'stocks', 64.30,88,0,C2,'https://logo.clearbit.com/paypal.com'],
    ['UBER', 'Uber',     'stocks', 74.50,88,0,C2,'https://logo.clearbit.com/uber.com'],
    ['SPOT', 'Spotify',  'stocks',298.70,89,0,C2,'https://logo.clearbit.com/spotify.com'],
    ['COIN', 'Coinbase', 'stocks',215.30,90,0,C2,'https://logo.clearbit.com/coinbase.com'],
    ['IBOV', 'Ibovespa', 'indices',128450.0,88,0,C2,'https://flagcdn.com/w40/br.png'],
  ];
  const txN = db.transaction(arr => { for (const a of arr) insNew.run(...a); });
  txN(novos);
  // Garante categorias OTC sempre operáveis (caso o banco antigo as tenha marcado fechadas)
  db.prepare(`UPDATE assets SET is_tradeable=1, closed_reason=NULL
              WHERE category IN ('crypto','otc','stocks_otc','indices_otc')`).run();
  db.prepare(`UPDATE assets SET is_tradeable=0, closed_reason=?
              WHERE category IN ('forex','stocks','indices','commodities')`).run(C2);
  console.log('✅ Ativos atualizados/adicionados');
}

// ────────────────────────────────────────────
// SEED DO ADMIN
// ────────────────────────────────────────────
function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const pwd   = process.env.ADMIN_PASSWORD;
  if (!email || !pwd) {
    console.warn('⚠️  ADMIN_EMAIL/ADMIN_PASSWORD não configurados');
    return;
  }
  const bcrypt = require('bcryptjs');
  const hash = bcrypt.hashSync(pwd, 12);
  const existing = db.prepare('SELECT id, is_admin FROM users WHERE email = ?').get(email);
  if (existing) {
    // Garante: senha sempre sincronizada com o .env + flag admin sempre 1 + desbloqueado
    db.prepare(
      'UPDATE users SET password = ?, is_admin = 1, is_blocked = 0 WHERE id = ?'
    ).run(hash, existing.id);
    console.log(`✅ Senha do admin (${email}) sincronizada com ADMIN_PASSWORD`);
  } else {
    db.prepare(
      'INSERT INTO users (name,email,password,is_admin,balance_demo) VALUES (?,?,?,1,50000)'
    ).run('Admin Donk', email, hash);
    console.log(`✅ Conta admin criada: ${email}`);
  }
}
seedAdmin();

module.exports = db;
