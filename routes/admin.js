/**
 * routes/admin.js — endpoints do painel admin
 *
 * Todas as rotas exigem auth + adminOnly.
 * Toda ação grava em admin_logs.
 */

const express = require('express');
const db = require('../db/database');
const { auth, adminOnly } = require('../middleware/auth');
const { sanitizeAmount, sanitizeString } = require('../utils/validators');
const { getAmlStatus } = require('../utils/aml');
const log = require('../utils/logger');

const router = express.Router();
router.use(auth, adminOnly);

function logAction(adminId, action, targetType, targetId, details) {
  db.prepare(`
    INSERT INTO admin_logs (admin_id, action, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(adminId, action, targetType, targetId, JSON.stringify(details || {}));
}

// ── Overview ───────────────────────────────────────────────────────────
router.get('/overview', (req, res) => {
  const userCount = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const balanceTotals = db.prepare(`
    SELECT COALESCE(SUM(balance_real),0) AS total_real,
           COALESCE(SUM(balance_demo),0) AS total_demo
    FROM users
  `).get();

  const depPending = db.prepare(
    `SELECT COUNT(*) c FROM deposits WHERE status = 'user_confirmed'`
  ).get().c;
  const wdPending = db.prepare(
    `SELECT COUNT(*) c FROM withdrawals WHERE status = 'pending'`
  ).get().c;

  const tradeStats = db.prepare(`
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN result='win'  THEN 1 ELSE 0 END) AS wins,
           SUM(CASE WHEN result='loss' THEN 1 ELSE 0 END) AS losses,
           COALESCE(SUM(amount), 0) AS volume
    FROM trades WHERE result != 'pending'
  `).get();

  const topAssets = db.prepare(`
    SELECT asset, COUNT(*) AS trades, COALESCE(SUM(amount),0) AS volume
    FROM trades WHERE result != 'pending'
    GROUP BY asset ORDER BY volume DESC LIMIT 5
  `).all();

  res.json({
    users: userCount,
    total_real: balanceTotals.total_real,
    total_demo: balanceTotals.total_demo,
    pending_deposits: depPending,
    pending_withdrawals: wdPending,
    trades: {
      total: tradeStats.total || 0,
      wins: tradeStats.wins || 0,
      losses: tradeStats.losses || 0,
      win_rate: tradeStats.total ? (tradeStats.wins / tradeStats.total * 100).toFixed(1) : '0.0',
      volume: tradeStats.volume || 0,
    },
    top_assets: topAssets,
  });
});

// ── Users ──────────────────────────────────────────────────────────────
router.get('/users', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 30;
  const offset = (page - 1) * limit;
  const total = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const rows = db.prepare(`
    SELECT id, name, email, phone, balance_real, balance_demo, is_demo,
           is_admin, is_blocked, kyc_status, created_at, last_login
    FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?
  `).all(limit, offset);
  // Anexa AML em cada usuário (pequeno overhead, mas útil pro admin)
  const users = rows.map(u => ({ ...u, aml: getAmlStatus(db, u.id) }));
  res.json({ total, page, pages: Math.ceil(total / limit), users });
});

router.post('/users/:id/balance', (req, res) => {
  const id = Number(req.params.id);
  const field = req.body.field === 'balance_demo' ? 'balance_demo' : 'balance_real';
  const a = sanitizeAmount(req.body.new_value, { min: 0, max: 10_000_000 });
  if (!a.ok) return res.status(400).json({ error: a.error });
  const u = db.prepare('SELECT id, balance_real, balance_demo FROM users WHERE id = ?').get(id);
  if (!u) return res.status(404).json({ error: 'Usuário não encontrado' });

  const before = u[field];
  db.prepare(`UPDATE users SET ${field} = ? WHERE id = ?`).run(a.amount, id);
  logAction(req.user.id, 'edit_balance', 'user', id, { field, before, after: a.amount });
  res.json({ success: true });
});

router.post('/users/:id/block', (req, res) => {
  const id = Number(req.params.id);
  const block = req.body.block ? 1 : 0;
  db.prepare('UPDATE users SET is_blocked = ? WHERE id = ?').run(block, id);
  logAction(req.user.id, block ? 'block_user' : 'unblock_user', 'user', id, {});
  res.json({ success: true });
});

// ── Deposits ────────────────────────────────────────────────────────────
router.get('/deposits', (req, res) => {
  const status = req.query.status || null;
  let rows;
  if (status) {
    rows = db.prepare(`
      SELECT d.*, u.name AS user_name, u.email AS user_email
      FROM deposits d JOIN users u ON u.id = d.user_id
      WHERE d.status = ? ORDER BY d.created_at DESC LIMIT 100
    `).all(status);
  } else {
    rows = db.prepare(`
      SELECT d.*, u.name AS user_name, u.email AS user_email
      FROM deposits d JOIN users u ON u.id = d.user_id
      ORDER BY d.created_at DESC LIMIT 100
    `).all();
  }
  res.json(rows);
});

router.post('/deposits/:id/approve', (req, res) => {
  const id = Number(req.params.id);
  const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(id);
  if (!dep) return res.status(404).json({ error: 'Depósito não encontrado' });
  if (dep.status === 'paid') return res.status(400).json({ error: 'Já aprovado' });

  const tx = db.transaction(() => {
    db.prepare(`UPDATE deposits SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
    db.prepare(`UPDATE users SET balance_real = balance_real + ? WHERE id = ?`).run(dep.amount, dep.user_id);
  });
  tx();
  logAction(req.user.id, 'approve_deposit', 'deposit', id, { amount: dep.amount, user: dep.user_id });
  log.info('deposit approved by admin', { id, admin: req.user.id });
  res.json({ success: true });
});

router.post('/deposits/:id/reject', (req, res) => {
  const id = Number(req.params.id);
  const note = sanitizeString(req.body.note, { max: 300 }) || 'Rejeitado pelo admin';
  const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(id);
  if (!dep) return res.status(404).json({ error: 'Depósito não encontrado' });
  if (dep.status === 'paid') return res.status(400).json({ error: 'Já foi pago, não pode rejeitar' });

  db.prepare(`UPDATE deposits SET status = 'rejected', admin_note = ?, paid_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(note, id);
  logAction(req.user.id, 'reject_deposit', 'deposit', id, { note });
  res.json({ success: true });
});

// ── Withdrawals ─────────────────────────────────────────────────────────
router.get('/withdrawals', (req, res) => {
  const status = req.query.status || null;
  let rows;
  if (status) {
    rows = db.prepare(`
      SELECT w.*, u.name AS user_name, u.email AS user_email
      FROM withdrawals w JOIN users u ON u.id = w.user_id
      WHERE w.status = ? ORDER BY w.created_at DESC LIMIT 100
    `).all(status);
  } else {
    rows = db.prepare(`
      SELECT w.*, u.name AS user_name, u.email AS user_email
      FROM withdrawals w JOIN users u ON u.id = w.user_id
      ORDER BY w.created_at DESC LIMIT 100
    `).all();
  }
  res.json(rows);
});

router.post('/withdrawals/:id/approve', (req, res) => {
  const id = Number(req.params.id);
  const wd = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(id);
  if (!wd) return res.status(404).json({ error: 'Saque não encontrado' });
  if (wd.status !== 'pending') return res.status(400).json({ error: 'Saque não está pendente' });

  // Saldo já foi debitado quando o usuário solicitou. Só marcamos como pago.
  db.prepare(`UPDATE withdrawals SET status = 'paid', processed_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
  logAction(req.user.id, 'approve_withdrawal', 'withdrawal', id, { amount: wd.amount, user: wd.user_id });
  res.json({ success: true });
});

router.post('/withdrawals/:id/reject', (req, res) => {
  const id = Number(req.params.id);
  const note = sanitizeString(req.body.note, { max: 300 }) || 'Rejeitado pelo admin';
  const wd = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(id);
  if (!wd) return res.status(404).json({ error: 'Saque não encontrado' });
  if (wd.status !== 'pending') return res.status(400).json({ error: 'Saque não está pendente' });

  // Estorna o saldo
  const tx = db.transaction(() => {
    db.prepare(`UPDATE withdrawals SET status = 'rejected', admin_note = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(note, id);
    db.prepare(`UPDATE users SET balance_real = balance_real + ? WHERE id = ?`).run(wd.amount, wd.user_id);
  });
  tx();
  logAction(req.user.id, 'reject_withdrawal', 'withdrawal', id, { note, refunded: wd.amount });
  res.json({ success: true });
});

// ── Trades ──────────────────────────────────────────────────────────────
router.get('/trades', (req, res) => {
  const rows = db.prepare(`
    SELECT t.*, u.name AS user_name, u.email AS user_email
    FROM trades t JOIN users u ON u.id = t.user_id
    ORDER BY t.created_at DESC LIMIT 50
  `).all();
  res.json(rows);
});

// ── Logs ────────────────────────────────────────────────────────────────
router.get('/logs', (req, res) => {
  const rows = db.prepare(`
    SELECT l.*, u.name AS admin_name
    FROM admin_logs l JOIN users u ON u.id = l.admin_id
    ORDER BY l.created_at DESC LIMIT 100
  `).all();
  res.json(rows);
});

module.exports = router;
