/**
 * utils/aml.js — Requisito anti-lavagem (AML)
 *
 * Regra: cliente precisa ter VOLUME OPERADO em conta REAL >= 3 × depósito acumulado
 *        antes de poder solicitar saque.
 *
 * - Conta apenas operações em conta REAL (`is_demo = 0`).
 * - Conta TODAS as operações fechadas (win, loss, expired). Pending não conta.
 * - Volume = soma dos `amount` apostados (não soma de profit).
 * - Requisito é sobre o DEPÓSITO ACUMULADO total (pago), não por depósito individual.
 *
 * Exemplo: depositou R$ 50 e R$ 50 (total R$ 100 pago) → precisa ter operado R$ 300.
 *          Sacou R$ 80 → depósito líquido = R$ 20 → requisito vira R$ 60.
 *
 * Isso é JUSTO e DIFERENTE de rollover predatório:
 *  - Multiplicador baixo (3× vs. 30× das corretoras pegadinha)
 *  - Não retém dinheiro indefinidamente
 *  - Transparente: o usuário vê barra de progresso o tempo todo
 *  - Objetivo é AML real, não prender cliente
 */

const MULTIPLIER = 3;

/**
 * Calcula o status AML de um usuário.
 * Retorna:
 *  - total_deposited:  soma de todos os depósitos pagos
 *  - total_withdrawn:  soma de todos os saques aprovados/pagos
 *  - net_deposit:      total_deposited - total_withdrawn (não pode ser negativo)
 *  - required_volume:  net_deposit * MULTIPLIER
 *  - operated_volume:  soma dos amount de trades reais fechados
 *  - remaining:        max(0, required_volume - operated_volume)
 *  - released:         true se já cumpriu o requisito
 *  - progress_pct:     percentual (0..100)
 *  - multiplier:       o multiplicador usado (pra UI)
 */
function getAmlStatus(db, userId) {
  const dep = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM deposits WHERE user_id = ? AND status = 'paid'
  `).get(userId);

  const wd = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM withdrawals WHERE user_id = ? AND status IN ('approved','paid')
  `).get(userId);

  const vol = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM trades
    WHERE user_id = ? AND is_demo = 0 AND result IN ('win','loss','expired')
  `).get(userId);

  const total_deposited = dep.total || 0;
  const total_withdrawn = wd.total || 0;
  const net_deposit = Math.max(0, total_deposited - total_withdrawn);
  const required_volume = parseFloat((net_deposit * MULTIPLIER).toFixed(2));
  const operated_volume = parseFloat((vol.total || 0).toFixed(2));
  const remaining = Math.max(0, parseFloat((required_volume - operated_volume).toFixed(2)));
  const released = remaining === 0;
  const progress_pct = required_volume > 0
    ? Math.min(100, parseFloat((operated_volume / required_volume * 100).toFixed(1)))
    : 100;

  return {
    multiplier: MULTIPLIER,
    total_deposited,
    total_withdrawn,
    net_deposit,
    required_volume,
    operated_volume,
    remaining,
    released,
    progress_pct,
  };
}

module.exports = { getAmlStatus, MULTIPLIER };
