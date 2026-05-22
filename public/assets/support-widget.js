// public/assets/support-widget.js — injeta botão flutuante de WhatsApp
(function () {
  const WHATSAPP = '5515981202705';
  const MSG = encodeURIComponent('Olá! Preciso de ajuda na Donk.');

  // Carrega o CSS uma vez
  if (!document.getElementById('support-widget-css')) {
    const l = document.createElement('link');
    l.id = 'support-widget-css';
    l.rel = 'stylesheet';
    l.href = '/assets/support-widget.css';
    document.head.appendChild(l);
  }

  function mount() {
    if (document.getElementById('support-fab')) return;
    const wrap = document.createElement('div');
    wrap.id = 'support-fab';
    wrap.className = 'support-fab';
    // FALLBACK INLINE STYLES — garantem tamanho/posição mesmo se o CSS demorar/falhar
    wrap.setAttribute('style',
      'position:fixed;bottom:20px;right:20px;z-index:9000;' +
      'display:flex;flex-direction:column;align-items:flex-end;gap:10px;' +
      'font-family:system-ui,sans-serif;width:56px;height:56px;'
    );
    wrap.innerHTML = `
      <a class="support-fab-btn" target="_blank" rel="noopener"
         href="https://wa.me/${WHATSAPP}?text=${MSG}"
         aria-label="Suporte via WhatsApp"
         style="width:56px;height:56px;background:#25D366;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;text-decoration:none;box-shadow:0 8px 24px rgba(37,211,102,.4);border:none;">
        <svg width="30" height="30" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" style="width:30px;height:30px;fill:#fff;display:block">
          <path d="M19.11 17.205c-.372 0-1.088 1.39-1.518 1.39a.63.63 0 0 1-.315-.1c-.802-.402-1.504-.817-2.163-1.447-.545-.516-1.146-1.29-1.46-1.963a.426.426 0 0 1-.073-.215c0-.33.99-.945.99-1.49 0-.143-.73-2.09-.832-2.335-.143-.372-.214-.487-.6-.487-.187 0-.36-.043-.53-.043-.302 0-.53.115-.746.315-.688.645-1.032 1.318-1.06 2.264v.114c-.015.99.472 1.977.96 2.78 1.16 1.91 2.58 3.5 4.388 4.61.65.395 2.59 1.522 3.327 1.522.358 0 1.04-.143 1.395-.343.395-.215.71-.7.71-1.146 0-.143-.072-.345-.072-.486 0-.343-.043-.387-.343-.5l-2.058-.44z"/>
          <path d="M16.026 0C7.18 0 .025 7.157.025 16.001c0 2.835.745 5.612 2.16 8.05L0 32l8.139-2.131a16 16 0 0 0 7.887 2.058C24.87 31.927 32 24.798 32 15.949 32 11.65 30.33 7.582 27.288 4.54 24.245 1.495 20.297-.014 16.026 0zm0 29.32a13.255 13.255 0 0 1-7.044-2.073l-.502-.31-5.224 1.387 1.382-5.114-.323-.534a13.262 13.262 0 0 1-2.058-7.085C2.257 8.31 8.428 2.156 16.026 2.156c3.692 0 7.157 1.437 9.762 4.045 2.604 2.608 4.04 6.075 4.04 9.748 0 7.598-6.205 13.371-13.802 13.371z"/>
        </svg>
      </a>
    `;
    document.body.appendChild(wrap);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
