/**
 * routes/user.js
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const { sanitizeString } = require('../utils/validators');
const { getAmlStatus } = require('../utils/aml');
const log = require('../utils/logger');

const router = express.Router();

// ── Upload de foto de perfil ──
const PHOTO_DIR = path.join(__dirname, '..', 'uploads', 'photos');
if (!fs.existsSync(PHOTO_DIR)) fs.mkdirSync(PHOTO_DIR, { recursive: true });
// servir estaticamente
router.use('/photos', express.static(PHOTO_DIR));
const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, PHOTO_DIR),
  filename: (req, file, cb) => {
    const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
    cb(null, `u${req.user.id}_${Date.now()}${ext}`);
  },
});
const photoUpload = multer({
  storage: photoStorage,
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Imagem inválida (use JPG, PNG, WEBP ou GIF)'));
  },
});

router.get('/me', auth, (req, res) => {
  const u = db.prepare(`
    SELECT id, name, email, phone, balance_real, balance_demo, account_type,
           is_demo, is_admin, kyc_status, photo_url, created_at
    FROM users WHERE id = ?
  `).get(req.user.id);
  if (!u) return res.status(404).json({ error: 'Usuário não encontrado' });
  res.json(u);
});

router.post('/profile-photo', auth, (req, res) => {
  photoUpload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    const url = `/api/photos/${req.file.filename}`;
    // remove foto anterior se existir
    try {
      const prev = db.prepare('SELECT photo_url FROM users WHERE id = ?').get(req.user.id);
      if (prev && prev.photo_url) {
        const oldFile = path.join(PHOTO_DIR, path.basename(prev.photo_url));
        if (fs.existsSync(oldFile) && oldFile !== path.join(PHOTO_DIR, req.file.filename)) {
          fs.unlinkSync(oldFile);
        }
      }
    } catch {}
    db.prepare('UPDATE users SET photo_url = ? WHERE id = ?').run(url, req.user.id);
    log.info('profile photo updated', { id: req.user.id });
    res.json({ photo_url: url });
  });
});

router.delete('/profile-photo', auth, (req, res) => {
  const prev = db.prepare('SELECT photo_url FROM users WHERE id = ?').get(req.user.id);
  if (prev && prev.photo_url) {
    try {
      const file = path.join(PHOTO_DIR, path.basename(prev.photo_url));
      if (fs.existsSync(file)) fs.unlinkSync(file);
    } catch {}
  }
  db.prepare('UPDATE users SET photo_url = NULL WHERE id = ?').run(req.user.id);
  res.json({ success: true });
});

router.post('/toggle-mode', auth, (req, res) => {
  const u = db.prepare('SELECT is_demo FROM users WHERE id = ?').get(req.user.id);
  const newMode = u.is_demo ? 0 : 1;
  db.prepare('UPDATE users SET is_demo = ? WHERE id = ?').run(newMode, req.user.id);
  res.json({ is_demo: newMode });
});

router.post('/reset-demo', auth, (req, res) => {
  db.prepare('UPDATE users SET balance_demo = 50000 WHERE id = ?').run(req.user.id);
  res.json({ balance_demo: 50000 });
});

router.put('/profile', auth, (req, res) => {
  const name = sanitizeString(req.body.name, { min: 2, max: 80 });
  const phone = req.body.phone ? sanitizeString(req.body.phone, { max: 30 }) : null;
  if (!name) return res.status(400).json({ error: 'Nome inválido' });
  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name, phone, req.user.id);
  log.info('profile updated', { id: req.user.id });
  res.json({ success: true });
});

router.post('/change-password', auth, async (req, res) => {
  const current = typeof req.body.current === 'string' ? req.body.current : '';
  const next = typeof req.body.next === 'string' ? req.body.next : '';
  if (next.length < 6) return res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres' });

  const u = db.prepare('SELECT password FROM users WHERE id = ?').get(req.user.id);
  const ok = await bcrypt.compare(current, u.password);
  if (!ok) return res.status(401).json({ error: 'Senha atual incorreta' });

  const hash = await bcrypt.hash(next, 12);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, req.user.id);
  log.info('password changed', { id: req.user.id });
  res.json({ success: true });
});

router.get('/stats', auth, (req, res) => {
  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total_trades,
      SUM(CASE WHEN result = 'win'  THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN result = 'loss' THEN 1 ELSE 0 END) AS losses,
      COALESCE(SUM(profit), 0) AS total_pnl
    FROM trades WHERE user_id = ? AND result != 'pending'
  `).get(req.user.id);

  const deposits = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM deposits WHERE user_id = ? AND status = 'paid'
  `).get(req.user.id);

  const withdrawals = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM withdrawals WHERE user_id = ? AND status IN ('approved','paid')
  `).get(req.user.id);

  res.json({
    total_trades: stats.total_trades || 0,
    wins: stats.wins || 0,
    losses: stats.losses || 0,
    win_rate: stats.total_trades ? (stats.wins / stats.total_trades * 100).toFixed(1) : '0.0',
    total_pnl: stats.total_pnl || 0,
    total_deposited: deposits.total || 0,
    total_withdrawn: withdrawals.total || 0,
    aml: getAmlStatus(db, req.user.id),
  });
});

module.exports = router;
