/* ═══════════════════════════════════════════════
   THEME — dark / light mode
   Persisted to localStorage. All colours are CSS
   custom properties so the entire UI adapts instantly.
═══════════════════════════════════════════════ */
'use strict';

const THEME = (() => {
  const KEY  = CONFIG.KEYS.THEME;
  const HTML = document.documentElement;

  function apply(t) {
    HTML.setAttribute('data-theme', t);
    localStorage.setItem(KEY, t);
    const icon = t === 'dark' ? '☀️' : '🌙';
    document.querySelectorAll('.theme-btn, .theme-fab').forEach(b => {
      // Only replace if the content is a single emoji
      if (b.textContent.trim().length <= 2) b.textContent = icon;
    });
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.content = t === 'dark' ? '#18181b' : '#006b3f';
  }

  function init() {
    const saved = localStorage.getItem(KEY)
      || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    apply(saved);
  }

  return {
    init,
    toggle: () => apply(HTML.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'),
    set:    t  => apply(t),
    get:    () => HTML.getAttribute('data-theme') || 'light',
  };
})();
