/**
 * utils/format.js
 */

function formatMoney(v) {
  const n = Number(v) || 0;
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function maskPixKey(key, type) {
  if (!key) return '';
  if (type === 'cpf') return key.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.***.***-$4');
  if (type === 'email') {
    const [u, d] = key.split('@');
    if (!d) return key;
    return u.slice(0, 2) + '***@' + d;
  }
  if (type === 'phone') return key.slice(0, 4) + '****' + key.slice(-2);
  return key.slice(0, 4) + '...' + key.slice(-4);
}

module.exports = { formatMoney, maskPixKey };
