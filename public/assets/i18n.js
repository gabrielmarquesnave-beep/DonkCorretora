/**
 * Donk i18n — sistema simples PT/EN
 * Uso:
 *   1) data-i18n="trade.buy"      → troca textContent do elemento
 *   2) data-i18n-ph="form.email"  → troca placeholder
 *   3) data-i18n-attr="title:tooltip.foo"  → troca attr "title"
 *   4) window.t('trade.buy')      → retorna string traduzida
 * Troca: window.DonkI18n.set('en'|'pt')  → re-renderiza tudo + dispara evento 'i18nchange'
 */
(function () {
  const LS_KEY = 'donk_lang';
  const DEFAULT = 'pt';
  const SUPPORTED = ['pt', 'en'];

  const DICT = {
    pt: {
      // ── Comuns ──
      'common.login': 'Entrar',
      'common.register': 'Criar Conta',
      'common.logout': 'Sair',
      'common.deposit': 'Depositar',
      'common.withdraw': 'Sacar',
      'common.profile': 'Perfil',
      'common.support': 'Suporte',
      'common.admin': 'Admin',
      'common.back': 'Voltar',
      'common.confirm': 'Confirmar',
      'common.cancel': 'Cancelar',
      'common.save': 'Salvar',
      'common.email': 'E-mail',
      'common.password': 'Senha',
      'common.loading': 'Carregando...',
      'common.copy': 'Copiar',
      'common.copied': 'Copiado!',
      'common.demo': 'DEMO',
      'common.real': 'REAL',
      'common.balance': 'Saldo',
      'common.amount': 'Valor',
      'common.value': 'Valor',
      'common.status': 'Status',
      'common.date': 'Data',
      'common.actions': 'Ações',
      'common.search': 'Buscar',
      'common.all': 'Todas',
      'common.open': 'Abertas',
      'common.wins': 'Ganhos',
      'common.losses': 'Perdas',
      'common.history': 'Histórico',
      'common.minutes': 'min',
      'common.seconds': 's',
      'common.next': 'Próximo',
      'common.welcome': 'Bem-vindo',
      'common.error': 'Erro',
      'common.success': 'Sucesso',
      'common.markets_open': 'Mercado Aberto',
      'common.trade_now': 'Negocie Agora',
      'common.online_now': 'Online agora',

      // ── Landing ──
      'landing.hero.title1': 'Opere opções binárias com',
      'landing.hero.title2': 'precisão e velocidade',
      'landing.hero.sub': 'Plataforma de trading intuitiva com até 95% de retorno por operação. Mais de 100 ativos, execução em milissegundos e suporte 24/7 em português.',
      'landing.hero.cta1': 'Comece com R$10 →',
      'landing.hero.cta2': 'Conta Demo Grátis',
      'landing.stats.traders': 'TRADERS ATIVOS AGORA',
      'landing.stats.volume': 'VOLUME MENSAL',
      'landing.stats.execution': 'EXECUÇÃO MÉDIA',
      'landing.feat.title': 'A Plataforma Mais Justa do Brasil',
      'landing.feat.sub': 'Sem pegadinhas, sem rollover, sem letras pequenas. O que você vê é o que você ganha.',
      'landing.cta.bottom': 'Pronto pra começar?',

      // ── Login ──
      'login.title': 'Bem-vindo de volta',
      'login.sub': 'Entre pra continuar operando',
      'login.btn': 'Entrar',
      'login.btn.loading': 'Entrando...',
      'login.forgot': 'Esqueceu a senha?',
      'login.or': 'ou',
      'login.demo_cta': 'Criar Conta Demo Grátis',
      'login.email_ph': 'seu@email.com',
      'login.pass_ph': 'Sua senha',

      // ── Register ──
      'register.title': 'Crie sua conta',
      'register.sub': 'R$ 10.000 em saldo demo grátis pra começar',
      'register.btn': 'Criar Conta',
      'register.btn.loading': 'Criando...',
      'register.has_account': 'Já tem conta?',
      'register.login_here': 'Faça login',
      'register.name': 'Nome completo',
      'register.name_ph': 'João Silva',
      'register.phone': 'Telefone',
      'register.phone_ph': '(11) 98765-4321',
      'register.terms': 'Ao criar, você aceita os Termos de Uso',

      // ── Trade ──
      'trade.buy': 'COMPRAR',
      'trade.sell': 'VENDER',
      'trade.call': 'CALL',
      'trade.put': 'PUT',
      'trade.profit_if_up': 'Lucro se subir',
      'trade.loss_if_up': 'Perda se subir',
      'trade.payout': 'Payout',
      'trade.duration': 'Duração',
      'trade.next_candle': 'Próx. vela',
      'trade.session': 'Sessão',
      'trade.hitrate': 'Acerto',
      'trade.today': 'Hoje',
      'trade.live': 'AO VIVO',
      'trade.connecting': 'conectando',
      'trade.in_progress': 'Operação em andamento',
      'trade.win': 'GANHOU',
      'trade.loss': 'PERDEU',
      'trade.search_assets': 'Buscar ativos...',
      'trade.add_asset': 'Adicionar ativo',
      'trade.repeat': 'Repetir última',
      'trade.amount_label': 'Valor',
      'trade.signal_up': 'Convicção alta',
      'trade.signal_dn': 'Convicção baixa',
      'trade.no_trades': 'Nenhuma operação ainda',
      'trade.expired': 'Expirada',
      'trade.pending': 'Pendente',
      'trade.toggle_demo': 'DEMO',
      'trade.toggle_real': 'REAL',

      // ── Depósito ──
      'deposit.title': 'Depositar via PIX',
      'deposit.sub': 'Escolha o valor, gere o QR e pague no app do seu banco',
      'deposit.subtitle': 'Depósito mínimo R$ 10 · Máximo R$ 5.000 · Crédito após confirmação manual',
      'deposit.step1': 'Escolha o valor',
      'deposit.step2': 'Pague via PIX',
      'deposit.step3': 'Aguardando confirmação',
      'deposit.amount': 'Valor do depósito',
      'deposit.min': 'Mínimo: R$10',
      'deposit.generate': 'Gerar PIX',
      'deposit.generating': 'Gerando...',
      'deposit.scan': 'Escaneie o QR Code',
      'deposit.copy_code': 'Copiar PIX Copia e Cola',
      'deposit.waiting': 'Aguardando confirmação...',
      'deposit.confirmed': 'Confirmado! Saldo atualizado',
      'deposit.history': 'Seus depósitos',
      'deposit.alert_info': '⚠️ Use o app do seu banco pra escanear o QR Code abaixo. Pague o valor exatamente. Pagamentos com valor diferente serão estornados.',
      'deposit.step_open': 'Abra o app do seu banco',
      'deposit.step_pix': 'Escolha PIX → Pagar com QR Code',
      'deposit.step_scan': 'Escaneie o código acima',
      'deposit.step_check': 'Confira o valor e finalize o pagamento',
      'deposit.step_back': 'Volte aqui e clique em "Já paguei"',
      'deposit.available_in': 'Disponível para confirmar em',
      'deposit.declare_label': 'Confirme o valor que você pagou (R$)',
      'deposit.declare_ph': 'Ex: 50,00',
      'deposit.already_paid': 'Já paguei',
      'deposit.cancel': 'Cancelar',
      'deposit.success_alert': '✅ Pagamento informado com sucesso! Vamos verificar o recebimento e creditar seu saldo. Costuma levar alguns minutos.',
      'deposit.back_trade': 'Voltar ao trading',
      'deposit.amount_invalid': 'Valor inválido. Mínimo R$ 10, máximo R$ 5000.',
      'deposit.back_to_trade': '← Voltar ao trading',

      // ── Saque ──
      'withdraw.title': 'Sacar',
      'withdraw.sub': 'Mínimo R$30 · Taxa R$2 · Aprovação manual',
      'withdraw.amount': 'Valor do saque',
      'withdraw.pix_key': 'Chave PIX',
      'withdraw.pix_type': 'Tipo de chave',
      'withdraw.pix_type_cpf': 'CPF',
      'withdraw.pix_type_email': 'E-mail',
      'withdraw.pix_type_phone': 'Telefone',
      'withdraw.pix_type_random': 'Chave aleatória',
      'withdraw.confirm': 'Solicitar saque',
      'withdraw.confirming': 'Enviando...',
      'withdraw.fee': 'Taxa',
      'withdraw.net': 'Líquido',
      'withdraw.you_receive': 'Você recebe',
      'withdraw.history': 'Seus saques',
      'withdraw.aml_progress': 'Progresso AML',
      'withdraw.aml_explanation': 'Volume operado precisa ser ≥ 3× depósito líquido',
      'withdraw.aml_locked': '🔒 Saque bloqueado — você ainda não operou volume suficiente',
      'withdraw.aml_ready': '✅ AML completo — pode sacar livre',
      'withdraw.balance_label': 'Saldo real disponível',
      'withdraw.invalid_amount': 'Valor inválido. Mínimo R$ 30.',
      'withdraw.no_key': 'Informe a chave PIX',
      'withdraw.back_to_trade': '← Voltar ao trading',

      // ── Perfil ──
      'profile.title': 'Perfil',
      'profile.account': 'Conta',
      'profile.security': 'Segurança',
      'profile.notifications': 'Notificações',
      'profile.lang': 'Idioma',
      'profile.theme': 'Tema',
      'profile.theme_dark': 'Escuro',
      'profile.theme_light': 'Claro',
      'profile.stats': 'Estatísticas',
      'profile.total_trades': 'Operações totais',
      'profile.winrate': 'Taxa de acerto',
      'profile.pnl': 'P&L total',
      'profile.member_since': 'Membro desde',
      'profile.change_password': 'Alterar senha',
      'profile.name': 'Nome',
      'profile.phone': 'Telefone',
      'profile.email_locked': 'E-mail (não editável)',
      'profile.save': 'Salvar alterações',
      'profile.saving': 'Salvando...',
      'profile.saved': 'Alterações salvas',
      'profile.current_pass': 'Senha atual',
      'profile.new_pass': 'Nova senha',
      'profile.new_pass_confirm': 'Confirmar nova senha',
      'profile.update_pass': 'Atualizar senha',
      'profile.reset_demo': 'Resetar saldo Demo',
      'profile.reset_demo_confirm': 'Deseja resetar o saldo Demo pra R$ 50.000?',
      'profile.demo_balance': 'Saldo Demo',
      'profile.real_balance': 'Saldo Real',
      'profile.back_to_trade': '← Voltar ao trading',
    },

    en: {
      // ── Common ──
      'common.login': 'Sign In',
      'common.register': 'Create Account',
      'common.logout': 'Log out',
      'common.deposit': 'Deposit',
      'common.withdraw': 'Withdraw',
      'common.profile': 'Profile',
      'common.support': 'Support',
      'common.admin': 'Admin',
      'common.back': 'Back',
      'common.confirm': 'Confirm',
      'common.cancel': 'Cancel',
      'common.save': 'Save',
      'common.email': 'Email',
      'common.password': 'Password',
      'common.loading': 'Loading...',
      'common.copy': 'Copy',
      'common.copied': 'Copied!',
      'common.demo': 'DEMO',
      'common.real': 'REAL',
      'common.balance': 'Balance',
      'common.amount': 'Amount',
      'common.value': 'Value',
      'common.status': 'Status',
      'common.date': 'Date',
      'common.actions': 'Actions',
      'common.search': 'Search',
      'common.all': 'All',
      'common.open': 'Open',
      'common.wins': 'Wins',
      'common.losses': 'Losses',
      'common.history': 'History',
      'common.minutes': 'min',
      'common.seconds': 's',
      'common.next': 'Next',
      'common.welcome': 'Welcome',
      'common.error': 'Error',
      'common.success': 'Success',
      'common.markets_open': 'Markets Open',
      'common.trade_now': 'Trade Now',
      'common.online_now': 'Online now',

      // ── Landing ──
      'landing.hero.title1': 'Trade binary options with',
      'landing.hero.title2': 'precision and speed',
      'landing.hero.sub': 'Intuitive trading platform with up to 95% return per trade. Over 100 assets, millisecond execution and 24/7 support.',
      'landing.hero.cta1': 'Start with $10 →',
      'landing.hero.cta2': 'Free Demo Account',
      'landing.stats.traders': 'ACTIVE TRADERS NOW',
      'landing.stats.volume': 'MONTHLY VOLUME',
      'landing.stats.execution': 'AVG EXECUTION',
      'landing.feat.title': "Brazil's Fairest Trading Platform",
      'landing.feat.sub': 'No tricks, no rollover, no fine print. What you see is what you get.',
      'landing.cta.bottom': 'Ready to start?',

      // ── Login ──
      'login.title': 'Welcome back',
      'login.sub': 'Sign in to keep trading',
      'login.btn': 'Sign In',
      'login.btn.loading': 'Signing in...',
      'login.forgot': 'Forgot password?',
      'login.or': 'or',
      'login.demo_cta': 'Create Free Demo Account',
      'login.email_ph': 'your@email.com',
      'login.pass_ph': 'Your password',

      // ── Register ──
      'register.title': 'Create your account',
      'register.sub': '$10,000 free demo balance to get started',
      'register.btn': 'Create Account',
      'register.btn.loading': 'Creating...',
      'register.has_account': 'Already have an account?',
      'register.login_here': 'Sign in',
      'register.name': 'Full name',
      'register.name_ph': 'John Smith',
      'register.phone': 'Phone',
      'register.phone_ph': '(11) 98765-4321',
      'register.terms': 'By creating, you accept the Terms of Use',

      // ── Trade ──
      'trade.buy': 'BUY',
      'trade.sell': 'SELL',
      'trade.call': 'CALL',
      'trade.put': 'PUT',
      'trade.profit_if_up': 'Profit if up',
      'trade.loss_if_up': 'Loss if up',
      'trade.payout': 'Payout',
      'trade.duration': 'Duration',
      'trade.next_candle': 'Next candle',
      'trade.session': 'Session',
      'trade.hitrate': 'Hit rate',
      'trade.today': 'Today',
      'trade.live': 'LIVE',
      'trade.connecting': 'connecting',
      'trade.in_progress': 'Trade in progress',
      'trade.win': 'WIN',
      'trade.loss': 'LOSS',
      'trade.search_assets': 'Search assets...',
      'trade.add_asset': 'Add asset',
      'trade.repeat': 'Repeat last',
      'trade.amount_label': 'Amount',
      'trade.signal_up': 'High conviction',
      'trade.signal_dn': 'Low conviction',
      'trade.no_trades': 'No trades yet',
      'trade.expired': 'Expired',
      'trade.pending': 'Pending',
      'trade.toggle_demo': 'DEMO',
      'trade.toggle_real': 'REAL',

      // ── Deposit ──
      'deposit.title': 'Deposit via PIX',
      'deposit.sub': 'Choose amount, generate QR and pay on your bank app',
      'deposit.subtitle': 'Min R$10 · Max R$5,000 · Credit after manual confirmation',
      'deposit.step1': 'Choose the amount',
      'deposit.step2': 'Pay via PIX',
      'deposit.step3': 'Awaiting confirmation',
      'deposit.amount': 'Deposit amount',
      'deposit.min': 'Minimum: R$10',
      'deposit.generate': 'Generate PIX',
      'deposit.generating': 'Generating...',
      'deposit.scan': 'Scan the QR Code',
      'deposit.copy_code': 'Copy PIX Code',
      'deposit.waiting': 'Awaiting confirmation...',
      'deposit.confirmed': 'Confirmed! Balance updated',
      'deposit.history': 'Your deposits',
      'deposit.alert_info': '⚠️ Use your bank app to scan the QR Code below. Pay the exact amount. Different amounts will be refunded.',
      'deposit.step_open': 'Open your bank app',
      'deposit.step_pix': 'Choose PIX → Pay with QR Code',
      'deposit.step_scan': 'Scan the code above',
      'deposit.step_check': 'Check the amount and finalize the payment',
      'deposit.step_back': 'Come back here and click "I paid"',
      'deposit.available_in': 'Available to confirm in',
      'deposit.declare_label': 'Confirm the amount you paid (R$)',
      'deposit.declare_ph': 'E.g.: 50.00',
      'deposit.already_paid': 'I paid',
      'deposit.cancel': 'Cancel',
      'deposit.success_alert': '✅ Payment reported successfully! We will verify receipt and credit your balance. Usually takes a few minutes.',
      'deposit.back_trade': 'Back to trading',
      'deposit.amount_invalid': 'Invalid amount. Min R$10, max R$5,000.',
      'deposit.back_to_trade': '← Back to trading',

      // ── Withdraw ──
      'withdraw.title': 'Withdraw',
      'withdraw.sub': 'Minimum R$30 · Fee R$2 · Manual approval',
      'withdraw.amount': 'Withdrawal amount',
      'withdraw.pix_key': 'PIX key',
      'withdraw.pix_type': 'Key type',
      'withdraw.pix_type_cpf': 'CPF',
      'withdraw.pix_type_email': 'Email',
      'withdraw.pix_type_phone': 'Phone',
      'withdraw.pix_type_random': 'Random key',
      'withdraw.confirm': 'Request withdrawal',
      'withdraw.confirming': 'Sending...',
      'withdraw.fee': 'Fee',
      'withdraw.net': 'Net',
      'withdraw.you_receive': 'You receive',
      'withdraw.history': 'Your withdrawals',
      'withdraw.aml_progress': 'AML Progress',
      'withdraw.aml_explanation': 'Traded volume must be ≥ 3× net deposit',
      'withdraw.aml_locked': '🔒 Withdrawal locked — you haven\'t traded enough volume yet',
      'withdraw.aml_ready': '✅ AML complete — free to withdraw',
      'withdraw.balance_label': 'Real balance available',
      'withdraw.invalid_amount': 'Invalid amount. Minimum R$30.',
      'withdraw.no_key': 'Enter the PIX key',
      'withdraw.back_to_trade': '← Back to trading',

      // ── Profile ──
      'profile.title': 'Profile',
      'profile.account': 'Account',
      'profile.security': 'Security',
      'profile.notifications': 'Notifications',
      'profile.lang': 'Language',
      'profile.theme': 'Theme',
      'profile.theme_dark': 'Dark',
      'profile.theme_light': 'Light',
      'profile.stats': 'Statistics',
      'profile.total_trades': 'Total trades',
      'profile.winrate': 'Win rate',
      'profile.pnl': 'Total P&L',
      'profile.member_since': 'Member since',
      'profile.change_password': 'Change password',
      'profile.name': 'Name',
      'profile.phone': 'Phone',
      'profile.email_locked': 'Email (not editable)',
      'profile.save': 'Save changes',
      'profile.saving': 'Saving...',
      'profile.saved': 'Changes saved',
      'profile.current_pass': 'Current password',
      'profile.new_pass': 'New password',
      'profile.new_pass_confirm': 'Confirm new password',
      'profile.update_pass': 'Update password',
      'profile.reset_demo': 'Reset Demo balance',
      'profile.reset_demo_confirm': 'Reset Demo balance to R$50,000?',
      'profile.demo_balance': 'Demo Balance',
      'profile.real_balance': 'Real Balance',
      'profile.back_to_trade': '← Back to trading',
    },
  };

  let current = (function () {
    try {
      const stored = localStorage.getItem(LS_KEY);
      if (stored && SUPPORTED.includes(stored)) return stored;
    } catch (_) {}
    // Auto-detect from browser
    const nav = (navigator.language || 'pt').toLowerCase();
    if (nav.startsWith('en')) return 'en';
    return DEFAULT;
  })();

  function t(key) {
    return (DICT[current] && DICT[current][key]) || (DICT[DEFAULT] && DICT[DEFAULT][key]) || key;
  }

  function applyAll(root) {
    const scope = root || document;
    // textContent
    scope.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.getAttribute('data-i18n');
      el.textContent = t(k);
    });
    // placeholder
    scope.querySelectorAll('[data-i18n-ph]').forEach(el => {
      const k = el.getAttribute('data-i18n-ph');
      el.setAttribute('placeholder', t(k));
    });
    // attr arbitrário (formato "attr:chave")
    scope.querySelectorAll('[data-i18n-attr]').forEach(el => {
      const raw = el.getAttribute('data-i18n-attr');
      raw.split(',').forEach(part => {
        const [attr, key] = part.split(':').map(s => s.trim());
        if (attr && key) el.setAttribute(attr, t(key));
      });
    });
    // toggle button labels
    scope.querySelectorAll('[data-i18n-toggle]').forEach(el => {
      el.textContent = current === 'pt' ? 'EN' : 'PT';
    });
    // <html lang>
    try { document.documentElement.setAttribute('lang', current === 'pt' ? 'pt-BR' : 'en'); } catch (_) {}
  }

  function set(lang) {
    if (!SUPPORTED.includes(lang)) return;
    current = lang;
    try { localStorage.setItem(LS_KEY, lang); } catch (_) {}
    applyAll();
    window.dispatchEvent(new CustomEvent('i18nchange', { detail: { lang } }));
  }

  function toggle() {
    set(current === 'pt' ? 'en' : 'pt');
  }

  // ── Bootstrap ──
  function init() {
    applyAll();
    // Auto-bind toggle: qualquer elemento com [data-i18n-toggle] vira botão de troca
    document.querySelectorAll('[data-i18n-toggle]').forEach(el => {
      el.addEventListener('click', toggle);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.DonkI18n = { t, set, toggle, get: () => current, supported: SUPPORTED };
  window.t = t;
})();
