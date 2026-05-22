/**
 * routes/trades.js
 */

const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const { tradeLimiter } = require('../middleware/rateLimit');
const { sanitizeAmount } = require('../utils/validators');
const { simulatePrice } = require('./assets');
const log = require('../utils/logger');

const router = express.Router();

const VALID_DURATIONS = [30, 60, 120, 300];

router.post('/trade', auth, tradeLimiter, (req, res) => {
  try {
    const { symbol, direction } = req.body;
    const duration = Number(req.body.duration);

    if (!symbol || typeof symbol !== 'string') return res.status(400).json({ error: 'Ativo inválido' });
    if (!['call', 'put'].includes(direction)) return res.status(400).json({ error: 'Direção inválida' });
    if (!VALID_DURATIONS.includes(duration)) return res.status(400).json({ error: 'Duração inválida' });

    const amt = sanitizeAmount(req.body.amount, { min: 2, max: 50000 });
    if (!amt.ok) return res.status(400).json({ error: amt.error });
    const amount = amt.amount;

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const balCol = user.is_demo ? 'balance_demo' : 'balance_real';
    const balance = user[balCol];
    if (amount > balance) return res.status(400).json({ error: 'Saldo insuficiente' });

    const asset = db.prepare('SELECT * FROM assets WHERE symbol = ?').get(symbol);
    if (!asset) return res.status(404).json({ error: 'Ativo não encontrado' });
    if (!asset.is_tradeable) {
      return res.status(403).json({ error: asset.closed_reason || 'Mercado fechado para este ativo' });
    }

    // Preço de ENTRADA é determinado EXCLUSIVAMENTE pelo servidor (anti-fraude)
    // Cliente pode mandar client_price como hint pra logging/telemetria, mas nunca é usado
    const live = req.app.locals.livePrices && req.app.locals.livePrices[symbol];
    let entryPrice;
    if (live && typeof live.price === 'number') {
      entryPrice = live.price;
      // Telemetria opcional: registra desvio cliente↔servidor pra detectar má-fé ou lag
      if (typeof req.body.client_price === 'number' && req.body.client_price > 0) {
        const diff = Math.abs(req.body.client_price - live.price) / live.price;
        if (diff > 0.01) log.warn(`price drift user=${user.id} sym=${symbol} client=${req.body.client_price} server=${live.price} diff=${(diff*100).toFixed(2)}%`);
      }
    } else {
      entryPrice = simulatePrice(asset.base_price);
    }

    // Débito + criação atômicos
    const tx = db.transaction(() => {
      db.prepare(`UPDATE users SET ${balCol} = ${balCol} - ? WHERE id = ?`).run(amount, user.id);
      const r = db.prepare(
        'INSERT INTO trades (user_id, asset, direction, amount, duration, entry_price, payout_percent, is_demo) VALUES (?,?,?,?,?,?,?,?)'
      ).run(user.id, symbol, direction, amount, duration, entryPrice, asset.payout, user.is_demo);
      return r.lastInsertRowid;
    });
    const tradeId = tx();

    setTimeout(() => resolveTrade(tradeId), duration * 1000);

    res.json({ success: true, trade_id: tradeId, entry_price: entryPrice, duration, payout: asset.payout });
  } catch (err) {
    log.error('trade error', err.message);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.get('/trades', auth, (req, res) => {
  // Filtra pelo modo atual do usuário (demo/real) — não vaza trades entre os modos
  const u = db.prepare('SELECT is_demo FROM users WHERE id = ?').get(req.user.id);
  const isDemo = u?.is_demo ? 1 : 0;
  const trades = db.prepare(
    'SELECT * FROM trades WHERE user_id = ? AND is_demo = ? ORDER BY created_at DESC LIMIT 50'
  ).all(req.user.id, isDemo);
  res.json(trades);
});

router.get('/trades/active', auth, (req, res) => {
  const trades = db.prepare(
    "SELECT * FROM trades WHERE user_id = ? AND result = 'pending' ORDER BY created_at DESC"
  ).all(req.user.id);
  res.json(trades);
});

function resolveTrade(tradeId) {
  try {
    const trade = db.prepare('SELECT * FROM trades WHERE id = ?').get(tradeId);
    if (!trade || trade.result !== 'pending') return;

    const asset = db.prepare('SELECT * FROM assets WHERE symbol = ?').get(trade.asset);
    const exitPrice = simulatePrice(asset ? asset.base_price : trade.entry_price);

    let result, profit;
    if (exitPrice === trade.entry_price) {
      result = 'expired';
      profit = 0;
    } else {
      const wentUp = exitPrice > trade.entry_price;
      const correct = (trade.direction === 'call' && wentUp) || (trade.direction === 'put' && !wentUp);
      if (correct) {
        result = 'win';
        profit = parseFloat((trade.amount * (trade.payout_percent / 100)).toFixed(2));
      } else {
        result = 'loss';
        profit = -trade.amount;
      }
    }

    const balCol = trade.is_demo ? 'balance_demo' : 'balance_real';
    const tx = db.transaction(() => {
      db.prepare(
        'UPDATE trades SET exit_price = ?, result = ?, profit = ?, closed_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(exitPrice, result, profit, tradeId);
      if (result === 'win') {
        const credit = trade.amount + profit;
        db.prepare(`UPDATE users SET ${balCol} = ${balCol} + ? WHERE id = ?`).run(credit, trade.user_id);
      } else if (result === 'expired') {
        db.prepare(`UPDATE users SET ${balCol} = ${balCol} + ? WHERE id = ?`).run(trade.amount, trade.user_id);
      }
    });
    tx();
  } catch (e) {
    log.error('resolveTrade error', e.message);
  }
}

module.exports = router;
