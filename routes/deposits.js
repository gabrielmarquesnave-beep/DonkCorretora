/**
 * routes/deposits.js
 *
 * Fluxo PIX estático (sem Asaas, modo atual):
 *   1. POST /api/deposit/create  → cria registro 'awaiting_payment', retorna instruções
 *      (cliente vê QR fixo do dono na tela)
 *   2. POST /api/deposit/:id/confirm  → cliente clica "Já paguei"
 *      Requer: ter passado pelo menos 60s desde a criação + valor confirmado
 *      Marca status = 'user_confirmed'
 *   3. Admin aprova (POST /api/admin/deposits/:id/approve) → status='paid' + credita balance_real
 *
 * Quando ASAAS_API_KEY estiver presente, o create vai gerar cobrança via Asaas
 * e o webhook automatiza o passo 3.
 */

const express = require('express');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const { moneyLimiter } = require('../middleware/rateLimit');
const { sanitizeAmount, sanitizeString } = require('../utils/validators');
const asaas = require('../services/asaas');
const log = require('../utils/logger');

const router = express.Router();

const MIN_AMOUNT = 10;
const MAX_AMOUNT = 5000;
const CONFIRM_WAIT_SECONDS = 60;

router.post('/deposit/create', auth, moneyLimiter, async (req, res) => {
  try {
    const a = sanitizeAmount(req.body.amount, { min: MIN_AMOUNT, max: MAX_AMOUNT });
    if (!a.ok) return res.status(400).json({ error: a.error });
    const amount = a.amount;

    let qr = null, copyPaste = null, chargeId = null, method = 'pix_static';

    if (asaas.isEnabled()) {
      method = 'asaas';
      const u = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.user.id);
      try {
        const charge = await asaas.createPixCharge({
          userId: u.id, userName: u.name, userEmail: u.email,
          amount, description: `Depósito Donk #${u.id}`,
        });
        chargeId = charge.id;
        qr = charge.qrCode;
        copyPaste = charge.copyPaste;
      } catch (e) {
        log.warn('Asaas falhou, fallback pix_static:', e.message);
        method = 'pix_static';
      }
    }

    const r = db.prepare(`
      INSERT INTO deposits (user_id, amount, method, status, asaas_charge_id, pix_qr_code, pix_copy_paste)
      VALUES (?, ?, ?, 'awaiting_payment', ?, ?, ?)
    `).run(req.user.id, amount, method, chargeId, qr, copyPaste);

    log.info('deposit created', { id: r.lastInsertRowid, user: req.user.id, amount, method });

    res.json({
      success: true,
      deposit_id: r.lastInsertRowid,
      amount,
      method,
      static_qr_url: method === 'pix_static' ? '/assets/pix-qr.jpeg' : null,
      asaas_qr_base64: method === 'asaas' ? qr : null,
      asaas_copy_paste: method === 'asaas' ? copyPaste : null,
      confirm_wait_seconds: CONFIRM_WAIT_SECONDS,
    });
  } catch (err) {
    log.error('deposit/create error', err.message);
    res.status(500).json({ error: 'Erro ao criar depósito' });
  }
});

router.get('/deposit/:id', auth, (req, res) => {
  const dep = db.prepare('SELECT * FROM deposits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!dep) return res.status(404).json({ error: 'Depósito não encontrado' });
  res.json(dep);
});

router.get('/deposits', auth, (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
  ).all(req.user.id);
  res.json(rows);
});

router.post('/deposit/:id/confirm', auth, moneyLimiter, (req, res) => {
  try {
    const dep = db.prepare('SELECT * FROM deposits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!dep) return res.status(404).json({ error: 'Depósito não encontrado' });
    if (dep.status !== 'awaiting_payment') {
      return res.status(400).json({ error: 'Este depósito já foi confirmado ou processado.' });
    }

    // Exigir espera mínima
    const createdAt = new Date(dep.created_at + 'Z').getTime();
    const elapsed = (Date.now() - createdAt) / 1000;
    if (elapsed < CONFIRM_WAIT_SECONDS) {
      const wait = Math.ceil(CONFIRM_WAIT_SECONDS - elapsed);
      return res.status(400).json({ error: `Aguarde mais ${wait}s antes de confirmar o pagamento.` });
    }

    // Exigir confirmação do valor (anti-engano)
    const declaredAmount = Number(req.body.declared_amount);
    if (!Number.isFinite(declaredAmount) || Math.abs(declaredAmount - dep.amount) > 0.01) {
      return res.status(400).json({ error: `Valor informado não confere. O depósito é de R$ ${dep.amount.toFixed(2)}.` });
    }

    const note = req.body.note ? sanitizeString(req.body.note, { max: 500 }) : null;

    db.prepare(`
      UPDATE deposits
      SET status = 'user_confirmed', user_note = ?, confirmed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(note, dep.id);

    log.info('deposit user_confirmed', { id: dep.id, user: req.user.id, amount: dep.amount });
    res.json({ success: true, message: 'Pagamento informado! Aguarde aprovação do admin.' });
  } catch (err) {
    log.error('deposit/confirm error', err.message);
    res.status(500).json({ error: 'Erro ao confirmar depósito' });
  }
});

// ── Webhook Asaas ────────────────────────────────────────────
router.post('/webhooks/asaas', express.json(), (req, res) => {
  try {
    if (!asaas.verifyWebhook(req)) {
      log.warn('asaas webhook: token inválido');
      return res.status(401).json({ error: 'unauthorized' });
    }
    const { event, payment } = req.body || {};
    log.info('asaas webhook', { event, charge: payment?.id });

    if (event === 'PAYMENT_CONFIRMED' || event === 'PAYMENT_RECEIVED') {
      const chargeId = payment?.id;
      if (!chargeId) return res.json({ ok: true });

      const dep = db.prepare('SELECT * FROM deposits WHERE asaas_charge_id = ?').get(chargeId);
      if (!dep) return res.json({ ok: true });
      if (dep.status === 'paid') return res.json({ ok: true });

      const tx = db.transaction(() => {
        db.prepare(`UPDATE deposits SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?`).run(dep.id);
        db.prepare(`UPDATE users SET balance_real = balance_real + ? WHERE id = ?`).run(dep.amount, dep.user_id);
      });
      tx();
      log.info('deposit auto-paid via Asaas', { id: dep.id, user: dep.user_id, amount: dep.amount });
    }
    res.json({ ok: true });
  } catch (err) {
    log.error('asaas webhook error', err.message);
    res.status(500).json({ error: 'webhook error' });
  }
});

module.exports = router;
