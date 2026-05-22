/**
 * services/asaas.js — Integração com Asaas (asaas.com)
 *
 * STATUS: NÃO HABILITADO POR PADRÃO.
 *   Enquanto ASAAS_API_KEY não estiver no .env, todo depósito usa modo
 *   "pix_static" (QR fixo do dono + confirmação manual via admin).
 *
 * Pra habilitar Asaas no futuro:
 *   1. Cadastre-se em https://asaas.com
 *   2. Pegue sua API key e wallet_id no painel
 *   3. Configure as env vars:
 *        ASAAS_API_KEY=...
 *        ASAAS_WALLET_ID=...           (opcional, pra split)
 *        ASAAS_ENV=sandbox             (ou production)
 *        ASAAS_WEBHOOK_TOKEN=...       (token pra validar webhook)
 *   4. No Asaas, configure webhook apontando pra:
 *        https://SEU-DOMINIO/api/webhooks/asaas
 */

const axios = require('axios');
const log = require('../utils/logger');

const BASE_URL = process.env.ASAAS_ENV === 'production'
  ? 'https://api.asaas.com/v3'
  : 'https://sandbox.asaas.com/api/v3';

function isEnabled() {
  return !!process.env.ASAAS_API_KEY;
}

function client() {
  return axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
    headers: {
      'access_token': process.env.ASAAS_API_KEY,
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Cria uma cobrança PIX no Asaas.
 * Retorna { id, qrCode, copyPaste, expiresAt }.
 */
async function createPixCharge({ userId, userName, userEmail, userCpf, amount, description }) {
  if (!isEnabled()) {
    throw new Error('Asaas não está habilitado. Configure ASAAS_API_KEY.');
  }
  const api = client();

  // 1. Garante o customer
  let customerId;
  try {
    const search = await api.get('/customers', { params: { email: userEmail } });
    if (search.data?.data?.length) {
      customerId = search.data.data[0].id;
    } else {
      const created = await api.post('/customers', {
        name: userName,
        email: userEmail,
        cpfCnpj: userCpf || undefined,
        externalReference: String(userId),
      });
      customerId = created.data.id;
    }
  } catch (e) {
    log.error('Asaas createCustomer error:', e.response?.data || e.message);
    throw new Error('Falha ao criar cliente no Asaas');
  }

  // 2. Cria a cobrança PIX
  const dueDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  try {
    const ch = await api.post('/payments', {
      customer: customerId,
      billingType: 'PIX',
      value: amount,
      dueDate,
      description: description || `Depósito Donk #${userId}`,
      externalReference: `donk_user_${userId}`,
    });

    const chargeId = ch.data.id;
    // 3. Busca o QR code
    const qr = await api.get(`/payments/${chargeId}/pixQrCode`);
    return {
      id: chargeId,
      qrCode: qr.data.encodedImage,    // base64
      copyPaste: qr.data.payload,      // string copia-e-cola
      expiresAt: qr.data.expirationDate,
    };
  } catch (e) {
    log.error('Asaas createPixCharge error:', e.response?.data || e.message);
    throw new Error('Falha ao gerar cobrança PIX no Asaas');
  }
}

/**
 * Valida assinatura do webhook do Asaas.
 * Asaas envia o token configurado no header `asaas-access-token`.
 */
function verifyWebhook(req) {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expected) return true; // se não configurou, aceita (modo permissivo)
  const got = req.headers['asaas-access-token'];
  return got && got === expected;
}

module.exports = {
  isEnabled,
  createPixCharge,
  verifyWebhook,
};
