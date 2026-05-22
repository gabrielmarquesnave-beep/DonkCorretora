/**
 * routes/auth.js
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signToken, setAuthCookie } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { isEmail, sanitizeString } = require('../utils/validators');
const log = require('../utils/logger');

const router = express.Router();

router.post('/register', authLimiter, async (req, res) => {
  try {
    const name = sanitizeString(req.body.name, { min: 2, max: 80 });
    const emailRaw = sanitizeString(req.body.email, { max: 120 });
    const phone = req.body.phone ? sanitizeString(req.body.phone, { max: 30 }) : null;
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name) return res.status(400).json({ error: 'Nome inválido' });
    if (!emailRaw || !isEmail(emailRaw)) return res.status(400).json({ error: 'E-mail inválido' });
    if (password.length < 6) return res.status(400).json({ error: 'Senha deve ter no mínimo 6 caracteres' });

    const email = emailRaw.toLowerCase();
    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return res.status(400).json({ error: 'E-mail já cadastrado' });

    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare(
      'INSERT INTO users (name, email, phone, password) VALUES (?, ?, ?, ?)'
    ).run(name, email, phone, hash);

    const token = signToken({ id: result.lastInsertRowid, email });
    setAuthCookie(res, token);
    log.info('register', { id: result.lastInsertRowid, email });
    res.json({ success: true, message: 'Conta criada com sucesso!' });
  } catch (err) {
    log.error('register error', err.message);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const emailRaw = sanitizeString(req.body.email, { max: 120 });
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!emailRaw || !password) return res.status(400).json({ error: 'E-mail e senha obrigatórios' });

    const email = emailRaw.toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) return res.status(401).json({ error: 'E-mail ou senha incorretos' });
    if (user.is_blocked) return res.status(403).json({ error: 'Conta bloqueada. Contate o suporte.' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'E-mail ou senha incorretos' });

    db.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    const token = signToken({ id: user.id, email: user.email });
    setAuthCookie(res, token);
    log.info('login', { id: user.id, email, is_admin: !!user.is_admin });
    res.json({ success: true, is_admin: !!user.is_admin });
  } catch (err) {
    log.error('login error', err.message);
    res.status(500).json({ error: 'Erro interno' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});

module.exports = router;
