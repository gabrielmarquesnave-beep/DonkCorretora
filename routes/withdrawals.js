/**
 * routes/withdrawals.js
 *
 * Saque PIX justo:
 *   - Mínimo R$ 30, máximo = saldo_real
 *   - Taxa fixa R$ 2 (cobrir custo do PIX, descontada do valor solicitado)
 *   - SEM ROLLOVER. SEM CONDIÇÕES. Saldo real = sacável.
 *   - Saque só sai do balance_real (nunca do demo).
 *   - Status: pending → approved/rejected pelo admin
 *   - Quando rejeitado: estorna o valor pro saldo
 */

const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const { moneyLimiter } = require('../middleware/rateLimit');
const { sanitizeAmount, validatePixKey } = require('../utils/validators');
const { getAmlStatus } = require('../utils/aml');
const log = require('../utils/logger');

const router = express.Router();

const MIN_AMOUNT = 30;
const FEE = 2;

// Endpoint público pro front saber o status anti-lavagem
router.get('/aml-status', auth, (req, res) => {
  res.json(getAmlStatus(db, req.user.id));
});

router.post('/withdraw', auth, moneyLimiter, (req, res) => {
  try {
    const u = db.prepare('SELECT balance_real FROM users WHERE id = ?').get(req.user.id);
    const a = sanitizeAmount(req.body.amount, { min: MIN_AMOUNT, max: u.balance_real });
    if (!a.ok) return res.status(400).json({ error: a.error });
    const amount = a.amount;

    if (amount <= FEE) {
      return res.status(400).json({ error: `Valor mínimo é R$ ${MIN_AMOUNT.toFixed(2)} (já considerando a taxa de R$ ${FEE.toFixed(2)})` });
    }

    // ── BLOQUEIO ANTI-LAVAGEM ──
    const aml = getAmlStatus(db, req.user.id);
    if (!aml.released) {
      return res.status(403).json({
        error: `Você precisa operar mais R$ ${aml.remaining.toFixed(2)} antes de poder sacar. Regra anti-lavagem: volume operado deve ser ≥ ${aml.multiplier}× depósitos. Já operou R$ ${aml.operated_volume.toFixed(2)} de R$ ${aml.required_volume.toFixed(2)}.`,
        aml,
      });
    }

    const v = validatePixKey(req.body.pix_key);
    if (!v.ok) return res.status(400).json({ error: v.error });

    const netAmount = parseFloat((amount - FEE).toFixed(2));

    // Débito + criação atômicos. Saldo sai já agora (anti-double-spend);
    // se admin rejeitar, estorna depois.
    const tx = db.transaction(() => {
      const fresh = db.prepare('SELECT balance_real FROM users WHERE id = ?').get(req.user.id);
      if (fresh.balance_real < amount) throw new Error('Saldo insuficiente');
      db.prepare('UPDATE users SET balance_real = balance_real - ? WHERE id = ?').run(amount, req.user.id);
      const r = db.prepare(`
        INSERT INTO withdrawals (user_id, amount, fee, net_amount, pix_key, pix_key_type, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `).run(req.user.id, amount, FEE, netAmount, v.normalized, v.type);
      return r.lastInsertRowid;
    });

    let wid;
    try { wid = tx(); }
    catch (e) {
      if (e.message === 'Saldo insuficiente') return res.status(400).json({ error: 'Saldo insuficiente' });
      throw e;
    }

    log.info('withdrawal created', { id: wid, user: req.user.id, amount, fee: FEE, net: netAmount });
    res.json({ success: true, withdrawal_id: wid, amount, fee: FEE, net_amount: netAmount });
  } catch (err) {
    log.error('withdraw error', err.message);
    res.status(500).json({ error: 'Erro ao solicitar saque' });
  }
});

router.get('/withdrawals', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT id, amount, fee, net_amount, pix_key_type, status, created_at, processed_at, admin_note
    FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 50
  `).all(req.user.id);
  res.json(rows);
});

module.exports = router;
