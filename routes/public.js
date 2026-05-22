/**
 * routes/public.js — Endpoints públicos (sem auth)
 */

const express = require('express');
const db = require('../db/database');

const router = express.Router();

/**
 * /api/public/prices — Preços ao vivo (sem auth) pro ticker da landing.
 */
router.get('/public/prices', (req, res) => {
  try {
    const live = req.app.locals.livePrices || {};
    const featured = [
      'BTC/USD','ETH/USD','SOL/USD','XRP/USD',
      'EUR/USD-OTC','GBP/USD-OTC','USD/JPY-OTC',
      'AAPL','TSLA','GOOGL','MSFT','AMZN',
      'GOLD','OIL','SILVER',
    ];
    const out = [];
    for (const sym of featured) {
      const s = live[sym];
      if (!s) continue;
      const dec = s.base >= 1000 ? 2 : s.base >= 1 ? 4 : 6;
      const changePct = ((s.price - s.base) / s.base) * 100;
      out.push({
        symbol: sym,
        display: sym.replace('-OTC',''),
        price: parseFloat(s.price.toFixed(dec)),
        change: parseFloat(changePct.toFixed(2)),
      });
    }
    res.json({ items: out, ts: Date.now() });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar preços' });
  }
});

router.get('/stats/public', (req, res) => {
  try {
    const wTotal = db.prepare(`SELECT COUNT(*) c, COALESCE(SUM(amount),0) v FROM withdrawals`).get();
    const wPagos = db.prepare(`SELECT COUNT(*) c, COALESCE(SUM(amount),0) v FROM withdrawals WHERE status='paid'`).get();
    const wAprov = db.prepare(`SELECT COUNT(*) c FROM withdrawals WHERE status IN ('paid','approved')`).get();
    const wRej   = db.prepare(`SELECT COUNT(*) c FROM withdrawals WHERE status='rejected'`).get();

    const tempo = db.prepare(`
      SELECT AVG((julianday(processed_at) - julianday(created_at)) * 24.0) AS horas
      FROM withdrawals WHERE status = 'paid' AND processed_at IS NOT NULL
    `).get();

    const users = db.prepare(`SELECT COUNT(*) c FROM users WHERE is_admin = 0`).get();

    const trades24h = db.prepare(`
      SELECT COUNT(*) c FROM trades
      WHERE result != 'pending' AND created_at >= datetime('now','-1 day')
    `).get();

    const vol = db.prepare(`SELECT COALESCE(SUM(amount),0) v FROM trades WHERE result != 'pending'`).get();

    res.json({
      withdrawals: {
        total: wTotal.c,
        paid: wPagos.c,
        approved: wAprov.c,
        rejected: wRej.c,
        total_paid_amount: wPagos.v,
        payment_rate: wTotal.c > 0
          ? parseFloat((wAprov.c / wTotal.c * 100).toFixed(1))
          : 100,
        avg_hours: tempo.horas ? parseFloat(tempo.horas.toFixed(1)) : null,
      },
      users: users.c,
      trades_24h: trades24h.c,
      total_volume: vol.v,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar estatísticas' });
  }
});

module.exports = router;
