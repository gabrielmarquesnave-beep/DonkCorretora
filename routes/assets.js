/**
 * routes/assets.js
 */

const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');

const router = express.Router();

function simulatePrice(base) {
  const variation = (Math.random() - 0.48) * base * 0.002;
  const decimals = base > 100 ? 2 : base > 1 ? 4 : 6;
  return parseFloat((base + variation).toFixed(decimals));
}

function generateHistory(base, points) {
  const h = [];
  let p = base;
  const decimals = base > 100 ? 2 : base > 1 ? 4 : 6;
  for (let i = 0; i < points; i++) {
    p += (Math.random() - 0.48) * base * 0.001;
    h.push(parseFloat(p.toFixed(decimals)));
  }
  return h;
}

router.get('/assets', auth, (req, res) => {
  const { category } = req.query;
  let rows;
  if (category && category !== 'all') {
    rows = db.prepare('SELECT * FROM assets WHERE category = ? AND is_active = 1').all(category);
  } else {
    rows = db.prepare('SELECT * FROM assets WHERE is_active = 1').all();
  }
  const data = rows.map(a => ({
    ...a,
    is_tradeable: !!a.is_tradeable,
    current_price: simulatePrice(a.base_price),
    change_percent: (Math.random() * 4 - 1.5).toFixed(2),
  }));
  res.json(data);
});

router.get('/assets/:symbol/price', auth, (req, res) => {
  const asset = db.prepare('SELECT * FROM assets WHERE symbol = ?').get(req.params.symbol);
  if (!asset) return res.status(404).json({ error: 'Ativo não encontrado' });
  const history = generateHistory(asset.base_price, 60);
  res.json({
    ...asset,
    is_tradeable: !!asset.is_tradeable,
    current_price: history[history.length - 1],
    history,
  });
});

// ─── FALLBACK HTTP do WebSocket ───
// Front faz polling aqui se o WS não conectar (ex: alguns proxies bloqueiam upgrade)
// Aceita query "?symbols=BTC/USD,ETH/USD" — retorna preços atuais do motor de preços
router.get('/prices', auth, (req, res) => {
  const live = req.app.locals.livePrices || {};
  const q = (req.query.symbols || '').split(',').filter(Boolean);
  const out = {};
  const syms = q.length ? q : Object.keys(live);
  for (const sym of syms) {
    const s = live[sym];
    if (!s) continue;
    const dec = s.base >= 1000 ? 2 : s.base >= 1 ? 4 : 6;
    out[sym] = parseFloat(s.price.toFixed(dec));
  }
  res.json({ prices: out, ts: Date.now() });
});

module.exports = router;
module.exports.simulatePrice = simulatePrice;
