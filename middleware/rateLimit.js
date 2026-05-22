/**
 * middleware/rateLimit.js — Limites por rota
 */

const rateLimit = require('express-rate-limit');

const message = (m) => ({ error: m });

// Login/Register: 10 tentativas / 15 min
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: message('Muitas tentativas. Aguarde 15 minutos.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// Trade: 60 por minuto (1/seg médio)
const tradeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: message('Você está operando rápido demais. Aguarde.'),
});

// Deposits/Withdrawals: 20 por 10 min
const moneyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: message('Muitas requisições financeiras. Aguarde alguns minutos.'),
});

// API geral
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: message('Muitas requisições. Aguarde.'),
});

module.exports = { authLimiter, tradeLimiter, moneyLimiter, generalLimiter };
