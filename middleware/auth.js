/**
 * middleware/auth.js — JWT em cookie httpOnly
 */

const jwt = require('jsonwebtoken');
const db = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'donk_default_secret_change_me';

function auth(req, res, next) {
  const token = req.cookies?.token || req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Não autenticado' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // Carrega usuário fresco do banco (pra is_blocked / is_admin atualizados)
    const u = db.prepare('SELECT id, email, is_admin, is_blocked FROM users WHERE id = ?').get(decoded.id);
    if (!u) return res.status(401).json({ error: 'Usuário não encontrado' });
    if (u.is_blocked) return res.status(403).json({ error: 'Conta bloqueada. Contate o suporte.' });
    req.user = u;
    next();
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
}

function adminOnly(req, res, next) {
  if (!req.user?.is_admin) return res.status(403).json({ error: 'Acesso restrito ao admin' });
  next();
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

module.exports = { auth, adminOnly, signToken, setAuthCookie, JWT_SECRET };
