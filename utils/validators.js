/**
 * utils/validators.js
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CPF_RE   = /^\d{11}$/;
const PHONE_RE = /^\+?\d{10,14}$/;
const RANDOM_PIX_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isEmail(s) {
  return typeof s === 'string' && EMAIL_RE.test(s);
}

function detectPixKeyType(rawKey) {
  if (typeof rawKey !== 'string') return null;
  const k = rawKey.trim();
  if (isEmail(k)) return 'email';
  const digits = k.replace(/\D/g, '');
  if (CPF_RE.test(digits)) return 'cpf';
  if (PHONE_RE.test('+' + digits) || PHONE_RE.test(k)) return 'phone';
  if (RANDOM_PIX_RE.test(k)) return 'random';
  return null;
}

function validatePixKey(rawKey) {
  const type = detectPixKeyType(rawKey);
  if (!type) return { ok: false, error: 'Chave PIX inválida. Use CPF, e-mail, telefone ou chave aleatória.' };
  let normalized = rawKey.trim();
  if (type === 'cpf' || type === 'phone') {
    normalized = normalized.replace(/\D/g, '');
  }
  if (type === 'email') normalized = normalized.toLowerCase();
  return { ok: true, type, normalized };
}

function sanitizeAmount(v, { min = 0, max = Infinity } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return { ok: false, error: 'Valor inválido' };
  if (n < min) return { ok: false, error: `Valor mínimo é R$ ${min.toFixed(2)}` };
  if (n > max) return { ok: false, error: `Valor máximo é R$ ${max.toFixed(2)}` };
  // Arredondar pra 2 casas (centavos)
  return { ok: true, amount: Math.round(n * 100) / 100 };
}

function sanitizeString(s, { max = 200, min = 0 } = {}) {
  if (typeof s !== 'string') return null;
  const trimmed = s.trim();
  if (trimmed.length < min || trimmed.length > max) return null;
  return trimmed;
}

module.exports = {
  isEmail,
  detectPixKeyType,
  validatePixKey,
  sanitizeAmount,
  sanitizeString,
};
