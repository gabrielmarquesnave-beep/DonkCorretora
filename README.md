# 🎯 Donk — Corretora de Opções Binárias (v14)

Corretora binária educacional / demo, **justa por padrão**: sem rollover, sem
condições escondidas, saldo real é totalmente sacável.

**v14 (fix de regressões da v13):**
- 🐛 **CRÍTICO — `onclick` voltou a funcionar.** A CSP da v13 estava bloqueando
  todos os event handlers inline (`onclick="..."`, `onsubmit="..."`) porque o
  helmet defaults adicionam `script-src-attr 'none'`. Agora `scriptSrcAttr`
  explícito permite inline. Botões CALL/PUT, modais, etc voltam a clicar.
- 🐛 **CRÍTICO — peek-bar mobile aparecia no desktop.** Os elementos
  `.sr-handle` e `.sr-peek` não tinham `display:none` por padrão, só era
  setado dentro do `@media(max-width:768px)`. No desktop apareciam botões
  duplicados feios cortados no canto da sidebar. Resolvido.
- 🐛 **Ícones de ouro/prata/petróleo voltaram.** A CSP da v13 não permitia
  `em-content.zobj.net` (CDN dos emojis Google grandes). Adicionado.
- 🐛 **WhatsApp gigante na tela de login.** Antes a CSS do widget era
  carregada via JS depois — se demorasse, o SVG ficava sem tamanho. Agora
  o widget vem com `width="56" height="56"` inline + style fallback inline,
  nunca mais explode.
- ✨ **Admin refeito visualmente.** Saiu DM Sans / Space Mono (apresentavam
  aparência pixelada / dot-matrix nos números). Entrou Sora + JetBrains
  Mono, paleta dark Donk (#04060F → gradientes), glassmorphism na topbar,
  KPIs com glow no topo, badges de status com bolinha de cor, select PIX
  com chevron SVG custom (sem o select nativo feio do browser), modais
  com backdrop blur e shadow profundo.

**v13:** botões CALL/PUT da peek bar refeitos no padrão premium; triângulos
unicode trocados por SVG; CSP ativo no helmet; `client_price` virou pura
telemetria (anti-fraude); aviso de risco no footer da landing.

**v12 (mobile-first + i18n):**
- 📱 **Trade.html refeito do zero pro mobile.** Bottom sheet draggable estilo
  Binance/TradingView com 3 estados (peek/full/hidden), peek-bar com valor +
  CALL/PUT compactos sempre visíveis, gráfico em tela cheia atrás.
- 🎯 **Mini Trader Mode:** ao operar, topbar/abas/pulso somem com animação,
  gráfico cresce, painel recolhe automaticamente.
- 📳 **Vibração háptica** ao tocar CALL/PUT, padrão de comemoração no win,
  pulso longo no loss (`navigator.vibrate`).
- ✨ **Floating P/L:** chip flutuante no topo do mobile durante operação,
  vira verde no win, vermelho no loss, com valor exato.
- 🔒 **Auth resiliente:** acaba o bug "login atualiza sozinho" no Xiaomi/Samsung.
  401 espera 2.5s pra retentar antes de redirecionar; visibilitychange (volta
  do background) só atualiza saldo silenciosamente em vez de bater redirect.
- 🌐 **i18n PT/EN completo:** sistema próprio em `/assets/i18n.js`, 150+ chaves,
  toggle EN/PT no header de toda página, auto-detect do navegador, persistência
  no localStorage, sem reload da página.
- ⚡ **Performance Android:** removido `backdrop-filter: blur` da topbar/abas/
  pulso no mobile (Xiaomi/Samsung baratos vão respirar). Botão "+ ativo" sticky
  com sombra pra ficar destacado no scroll horizontal.
- 🐛 **Bug do `}` extra fechando dois `@media`** no CSS do trade.html corrigido
  (era esse que sutilmente quebrava breakpoints menores).

**v11 (premium):** landing reformulada estilo IQ Option (ticker ao vivo, hero
animado, scroll reveal, timeline, awards, carrossel de depoimentos, partículas),
páginas de login/register/deposit/withdraw/profile no mesmo padrão premium
(glassmorphism, paleta cinematográfica, animações). Seed do admin agora
**sincroniza a senha** com `ADMIN_PASSWORD` a cada boot — trocar senha = mudar
env var + redeploy. Novo endpoint público `/api/public/prices` pro ticker da
landing rodar sem login.

## 🌐 i18n — como funciona

Carregue `/assets/i18n.js` na página (já está em todas).

**Marcar elementos pra tradução:**
```html
<!-- Texto -->
<h1 data-i18n="login.title">Bem-vindo de volta</h1>

<!-- Placeholder -->
<input data-i18n-ph="login.email_ph" placeholder="seu@email.com">

<!-- Botão de troca (vira "EN" se atual é PT e vice-versa) -->
<button data-i18n-toggle>EN</button>
```

**Trocar por código:**
```js
window.DonkI18n.set('en');  // ou 'pt'
window.DonkI18n.toggle();
window.t('trade.buy');      // → "BUY" ou "COMPRAR"
```

Adicionar nova chave: editar `/public/assets/i18n.js` no objeto `DICT`.

## 📱 Bottom sheet (mobile trade.html)

API global:
```js
window.donkSheet.open();     // estado "full"
window.donkSheet.peek();     // estado padrão (visível com CALL/PUT)
window.donkSheet.hide();     // só handle
window.donkSheet.toggle();   // full ↔ peek
window.donkSheet.state();    // retorna estado atual
```

## ⚙️ Estrutura

```
donk/
├── server.js              # entrada do Express
├── package.json
├── Dockerfile
├── .env.example           # copie pra .env e preencha
├── .gitignore
├── README.md
├── db/
│   └── database.js        # schema + seeds + migrações idempotentes
├── services/
│   └── asaas.js           # integração modular Asaas (desligada por padrão)
├── middleware/
│   ├── auth.js            # JWT em cookie httpOnly + adminOnly
│   └── rateLimit.js       # rate limits por rota
├── utils/
│   ├── logger.js
│   ├── validators.js      # PIX, e-mail, money, strings
│   └── format.js
├── routes/
│   ├── auth.js            # /register /login /logout
│   ├── user.js            # /me /toggle-mode /reset-demo /profile /stats
│   ├── assets.js          # /assets /assets/:symbol/price
│   ├── trades.js          # /trade /trades /trades/active
│   ├── deposits.js        # /deposit/create /:id/confirm + webhook Asaas
│   ├── withdrawals.js     # /withdraw /withdrawals
│   ├── admin.js           # /admin/* (somente is_admin=1)
│   └── kyc.js             # /kyc (multer upload)
├── public/
│   ├── index.html         # landing
│   ├── login.html
│   ├── register.html
│   ├── trade.html         # painel de trading
│   ├── deposit.html       # depósito PIX (QR estático ou Asaas)
│   ├── withdraw.html      # saque PIX
│   ├── profile.html
│   ├── admin.html         # painel admin
│   └── assets/
│       └── pix-qr.jpeg    # QR PIX estático do dono
└── uploads/                # criada em runtime (KYC docs)
```

---

## 🚀 Rodar localmente

```bash
cd donk
cp .env.example .env       # edite o .env e preencha os valores
npm install
npm start
# Acesse http://localhost:3000
```

Na primeira execução:
- O banco SQLite é criado em `db/donk.db`
- 46 ativos são carregados (criptos + OTC operáveis; resto fechado)
- Se `ADMIN_EMAIL` e `ADMIN_PASSWORD` estão no `.env`, a conta admin é criada (ou
  promovida se já existir)

---

## ☁️ Deploy no Render.com (passo a passo)

1. **Suba o código pro GitHub** (sem o `.env`! ele está no `.gitignore`):
   ```bash
   git init
   git add .
   git commit -m "Donk v2"
   git remote add origin https://github.com/SEU_USUARIO/donk.git
   git push -u origin main
   ```

2. **No Render**, clique em **New → Web Service** → conecte o repo.

3. **Configuração**:
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Plano**: Free

4. **Environment Variables** (clique em "Advanced" → adicione uma por uma):

   | Chave | Valor |
   |-------|-------|
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | uma string longa aleatória |
   | `ADMIN_EMAIL` | seu e-mail de admin |
   | `ADMIN_PASSWORD` | sua senha de admin |

5. **Persistent Disk** (importante! senão o SQLite é apagado a cada deploy):
   - Adicione um disco com mount path `/app/db` (e outro pra `/app/uploads` se
     quiser persistir os arquivos KYC). Plano Free dá 1 GB.

6. Deploy → seu site vai pra `https://donk.onrender.com`.

> ⚠️ O Free Tier do Render dorme após 15 min sem tráfego. O primeiro acesso
> depois disso demora ~30s pra "acordar".

---

## 🔐 Acesso ao painel admin

1. Faça login com o e-mail/senha definidos em `ADMIN_EMAIL` e `ADMIN_PASSWORD`
2. Acesse `/admin`
3. Você verá KPIs, depósitos pendentes, saques pendentes, usuários, operações, logs

A conta admin é detectada pela coluna `is_admin = 1` no banco. Toda ação
administrativa é registrada na tabela `admin_logs`.

### Fluxo de depósito (sem Asaas)

1. Usuário gera um depósito em `/deposit` → vê o QR estático
2. Após 60 segundos, o botão "Já paguei" libera (e pede confirmação do valor)
3. Admin vê em `/admin → Depósitos → Aguardando aprovação`
4. Confere o PIX recebido na conta → clica **Aprovar** → saldo creditado
5. (Ou **Rejeitar** com motivo se o pagamento não bateu)

### Fluxo de saque

1. Usuário pede saque em `/withdraw` → valor sai do saldo na hora
2. Admin vê em `/admin → Saques → Pendentes`
3. Envia o PIX pela mão → clica **Marcar como pago**
4. (Ou **Rejeitar** com motivo → valor é estornado pro usuário)

---

## 💸 Habilitar Asaas (automação de depósitos) — depois

Quando quiser automatizar:

1. Crie conta em https://www.asaas.com
2. No painel Asaas, vá em **Integrações → API** e copie sua API Key
3. Adicione no `.env` (ou nas env vars do Render):
   ```
   ASAAS_API_KEY=sua_chave
   ASAAS_ENV=production
   ASAAS_WEBHOOK_TOKEN=qualquer_string_secreta
   ```
4. No Asaas, em **Integrações → Webhooks**, adicione um webhook apontando pra:
   `https://SEU-DOMINIO/api/webhooks/asaas`
   - Use o mesmo token de `ASAAS_WEBHOOK_TOKEN`
   - Marque o evento "Pagamento confirmado"
5. Faça redeploy. A partir daí, cada depósito vai gerar uma cobrança no Asaas e
   o webhook credita o saldo automaticamente.

O fallback pro QR estático fica ativo caso a chamada do Asaas falhe.

---

## 📡 API Endpoints

### Auth (com rate limit)
- `POST /api/register` — `{ name, email, phone?, password }`
- `POST /api/login` — `{ email, password }`
- `POST /api/logout`

### Usuário
- `GET  /api/me`
- `PUT  /api/profile` — `{ name, phone }`
- `POST /api/change-password` — `{ current, next }`
- `POST /api/toggle-mode`
- `POST /api/reset-demo`
- `GET  /api/stats`
- `POST /api/kyc` (multipart: `doc`, `selfie`)

### Ativos
- `GET /api/assets?category=all|crypto|otc|forex|stocks|indices|commodities`
- `GET /api/assets/:symbol/price`

### Trading
- `POST /api/trade` — `{ symbol, direction, amount, duration }`
- `GET  /api/trades`
- `GET  /api/trades/active`

### Depósitos
- `POST /api/deposit/create` — `{ amount }`
- `POST /api/deposit/:id/confirm` — `{ declared_amount, note? }` (após 60s)
- `GET  /api/deposit/:id`
- `GET  /api/deposits`
- `POST /api/webhooks/asaas` (público, validado por token)

### Saques
- `POST /api/withdraw` — `{ amount, pix_key }` (bloqueado se AML não cumprido)
- `GET  /api/withdrawals`
- `GET  /api/aml-status` — status anti-lavagem do usuário logado

### Admin (todas exigem `is_admin = 1`)
- `GET  /api/admin/overview`
- `GET  /api/admin/users?page=N`
- `POST /api/admin/users/:id/balance` — `{ field, new_value }`
- `POST /api/admin/users/:id/block` — `{ block: true|false }`
- `GET  /api/admin/deposits?status=...`
- `POST /api/admin/deposits/:id/approve`
- `POST /api/admin/deposits/:id/reject` — `{ note }`
- `GET  /api/admin/withdrawals?status=...`
- `POST /api/admin/withdrawals/:id/approve`
- `POST /api/admin/withdrawals/:id/reject` — `{ note }`
- `GET  /api/admin/trades`
- `GET  /api/admin/logs`

---

## 🛡️ Segurança

- **Helmet** nos headers HTTP
- **Rate limiting** em login/register/trade/deposit/withdraw
- **JWT em cookie httpOnly** (sameSite=lax, secure em produção)
- **bcrypt salt rounds = 12**
- **Inputs validados/sanitizados** server-side
- **better-sqlite3** com prepared statements
- **`is_blocked` é verificado a cada request** (bloqueio toma efeito imediato)
- **Trust proxy = 1** (Render/Heroku)
- **Tudo que admin faz é logado**

---

## 📋 Política da plataforma (visível pro usuário)

- ❌ Sem rollover predatório
- ❌ Sem bônus com condições
- ✅ Saldo real = sacável, depois de cumprida a regra anti-lavagem
- ✅ Taxa fixa de R$ 2 por saque (cobre o custo do PIX)
- ✅ Mínimo de saque: R$ 30
- ✅ Mínimo de depósito: R$ 10 / Máximo: R$ 5.000

### 🛡️ Regra anti-lavagem (AML)

Pra evitar uso indevido da plataforma pra lavagem de dinheiro:

> **Volume operado em conta real ≥ 3× depósito líquido**, antes de liberar saque.

Exemplo: cliente deposita R$ 50 → precisa ter R$ 150 em volume operado (ganho ou
perda, tudo conta) antes de poder sacar. Depois disso, qualquer saque libera.

**Por que isso é diferente de rollover predatório:**
- Multiplicador BAIXO (3× vs. 30×+ típicos)
- Saldo NUNCA é confiscado nem expira
- Barra de progresso visível em `/withdraw` e `/profile`
- Mensagem clara em vez de letra miúda

A implementação está em `utils/aml.js` (mude `MULTIPLIER` se quiser ajustar).

### 📞 Suporte

- **WhatsApp:** +55 15 98120-2705 (botão flutuante em todas as páginas)
- **E-mail:** gabrielmtk10@gmail.com
- **Página:** `/support` com FAQ

Pra trocar os contatos: edite `public/assets/support-widget.js` e `public/support.html`.

---

## 📊 Ativos disponíveis

### 🟢 Operáveis 24/7
- **Criptomoedas (10):** BTC/USD, ETH/USD, SOL/USD, BNB/USD, XRP/USD, ADA/USD, DOGE/USD, DOT/USD, AVAX/USD, MATIC/USD
- **OTC (8):** EUR/USD OTC, GBP/USD OTC, USD/JPY OTC, AUD/USD OTC, USD/CAD OTC, BTC OTC, ETH OTC, GOLD OTC

### 🔒 Mercado Fechado (vão abrir conforme integração com fonte real de dados)
- Forex (10 pares)
- Ações (8)
- Índices (5)
- Commodities (5)

---

## 🛠️ Tecnologias

- **Backend:** Node.js 18+ · Express · better-sqlite3
- **Auth:** JWT · bcryptjs · cookies httpOnly
- **Segurança:** helmet · express-rate-limit
- **Pagamento (futuro):** axios → Asaas REST API
- **Frontend:** HTML/CSS/JS puro, fontes DM Sans + Space Mono

---

## 📦 Próximos passos sugeridos

- [ ] Habilitar Asaas em produção e testar o webhook em sandbox
- [ ] Plugar fonte real de preços (Binance WS pra cripto, Twelve Data pra ações)
- [ ] Notificações por e-mail (depósito aprovado, saque pago) via SendGrid/Resend
- [ ] Suporte por WhatsApp embedado (botão flutuante)
- [ ] 2FA opcional (TOTP) pro admin
- [ ] Backup automático do `donk.db` pro S3/R2
- [ ] CSP estrito no helmet (hoje desligado pelo inline JS)
- [ ] Migrar SQLite → Postgres quando o tráfego crescer (Render Postgres free tier)
