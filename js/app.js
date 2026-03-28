/* ═══════════════════════════════════════════════
   APP — Bootstrap, routing, view activation
   This file loads last — all other modules ready.
   Single Responsibility: orchestration only.
   No business logic here. Delegates to modules.
═══════════════════════════════════════════════ */
'use strict';

const APP = (() => {

  /* ── Navigate to a view ── */
  function goTo(view) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const el = document.getElementById('view-' + view);
    if (el) el.classList.add('active');
    window.scrollTo(0, 0);
    if (view === 'admin-login') _checkAdminSetup();
  }

  /* ── Admin login page: show first-time setup OR plain login ──
     Key behaviour:
     • If no super admin exists → show "Create Admin Account" form (runs ONCE, forever)
     • Once super admin is created → that form disappears and never comes back
     • Remaining visits show only email + password — no "Super Admin" label visible
  ── */
  async function _checkAdminSetup() {
    try {
      const exists = await DB.SA.exists();
      if (!exists) {
        document.getElementById('al-setup').style.display = 'block';
        document.getElementById('al-login').style.display = 'none';
        document.getElementById('al-title').textContent   = 'Create Admin Account';
        document.getElementById('al-sub').textContent     = 'First-time setup — this form only appears once.';
      } else {
        document.getElementById('al-setup').style.display = 'none';
        document.getElementById('al-login').style.display = 'block';
        document.getElementById('al-title').textContent   = 'Admin Portal';
        document.getElementById('al-sub').textContent     = 'Sign in with your admin credentials';
      }
    } catch {
      // Firebase not yet configured — default to login form
      document.getElementById('al-setup').style.display = 'none';
      document.getElementById('al-login').style.display = 'block';
    }
  }

  /* ── Activate admin dashboard (super admin or co-admin) ── */
  async function activateAdmin(user) {
    if (user.role === 'superAdmin') {
      document.getElementById('sadm-name-tb').textContent = user.name || 'Administrator';
      goTo('sadmin');
      // Check for pending co-admin applications (show notification dot)
      try {
        const cas = await DB.CA.getAll();
        const dot = document.getElementById('cadm-dot');
        if (dot) dot.style.display = cas.some(c => c.status === 'pending') ? 'inline-block' : 'none';
      } catch {}
      SADM.tab('ids');
    } else if (user.role === 'coAdmin') {
      document.getElementById('cadm-tb-name').textContent = user.name || 'Co-Admin';
      goTo('cadmin');
      CADM.tab('ids');
    }
  }

  /* ── Activate lecturer or TA dashboard ── */
  async function activateLecturer(user) {
    const isTA = user.role === 'ta';

    // Set topbar info
    document.getElementById('lec-tb-name').textContent    = user.name || user.email;
    document.getElementById('lec-tb-title').textContent   = isTA ? 'Teaching Assistant Dashboard' : 'Lecturer Dashboard';
    const pill = document.getElementById('lec-role-pill');
    if (pill) {
      pill.textContent = isTA ? 'Teaching Assistant' : 'Lecturer';
      pill.className   = isTA ? 'rpill rpill-teal' : 'rpill rpill-ug';
    }

    // TA tab only visible to lecturers
    const taTab = document.getElementById('ta-tab');
    if (taTab) taTab.style.display = isTA ? 'none' : 'inline-block';

    // Pre-fill session form fields
    const lecnameEl = document.getElementById('l-lecname');
    if (lecnameEl) lecnameEl.value = user.name || user.email;
    const lecidEl = document.getElementById('lecid-val');
    if (lecidEl) lecidEl.textContent = user.lecId || (isTA ? 'Teaching Assistant' : '—');

    goTo('lecturer');
    LEC.resetForm();

    // Activate default tab
    LEC.tab('session');
  }

  /* ── Boot sequence ── */
  async function boot() {
    // 1. Apply saved theme immediately (prevents flash of wrong mode)
    THEME.init();

    // 2. Register service worker for offline support
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    // 3. Offline banner
    const offBar = document.getElementById('offline-bar');
    window.addEventListener('online',  () => { if (offBar) offBar.style.display = 'none'; });
    window.addEventListener('offline', () => { if (offBar) offBar.style.display = 'block'; });
    if (!navigator.onLine && offBar) offBar.style.display = 'block';

    // 4. Populate all UG department dropdowns present in the HTML
    ['ls-dept', 'ca-dept'].forEach(id => UI.fillDeptSelect(id));

    // 5. QR check-in route — student arrived via scanned QR link
    const params = new URLSearchParams(location.search);
    const ci     = params.get('ci');
    if (ci) {
      goTo('stu-checkin');
      await STU.init(ci);
      return;
    }

    // 6. TA signup route — arrived via invite email link
    if (location.hash === '#ta-signup') {
      const code = params.get('code');
      if (code) {
        const el = document.getElementById('ts-code');
        if (el) el.value = code.toUpperCase();
      }
      goTo('ta-signup');
      return;
    }

    // 7. Restore session — works across devices & page refreshes
    const saved = AUTH.getSession();
    if (saved) {
      try {
        if (saved.role === 'superAdmin' || saved.role === 'coAdmin') {
          await activateAdmin(saved); return;
        }
        if (saved.role === 'lecturer' || saved.role === 'ta') {
          await activateLecturer(saved); return;
        }
      } catch (err) {
        console.warn('Session restore failed:', err.message);
        AUTH.clearSession();
      }
    }

    // 8. Default — landing page
    goTo('landing');
  }

  // Run when DOM is ready
  window.addEventListener('DOMContentLoaded', boot);

  // Expose _checkAdminSetup so AUTH.setupSuperAdmin can trigger it after creation
  return { goTo, activateAdmin, activateLecturer, _checkAdminSetup };
})();
