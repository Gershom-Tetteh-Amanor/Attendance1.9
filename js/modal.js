/* ═══════════════════════════════════════════════
   MODAL — Custom pop-up system
   Replaces ALL browser alert / confirm / prompt.
   Every modal is themed, accessible, animated.

   API:
     await MODAL.alert(title, msg, opts?)
     await MODAL.success(title, msg?)
     await MODAL.error(title, msg?)
     const ok  = await MODAL.confirm(title, msg?, opts?)
     const val = await MODAL.prompt(title, msg?, opts?)
     MODAL.loading(msg?)
     MODAL.close()
═══════════════════════════════════════════════ */
'use strict';

const MODAL = (() => {
  /* ── DOM refs (cached) ── */
  const el = id => document.getElementById(id);
  const E = {
    overlay: () => el('modal-overlay'),
    box:     () => el('modal-box'),
    icon:    () => el('modal-icon'),
    title:   () => el('modal-title'),
    msg:     () => el('modal-msg'),
    input:   () => el('modal-input'),
    actions: () => el('modal-actions'),
  };

  let _escFn = null;

  /* ── Core show ── */
  function _show({ icon='', title='', msg='', actions=[], showInput=false, inputPlaceholder='', inputDefault='', inputType='text' }) {
    E.icon().innerHTML  = icon;
    E.title().textContent = title;
    E.msg().innerHTML   = msg;
    E.actions().innerHTML = '';

    const inp = E.input();
    if (showInput) {
      inp.type        = inputType;
      inp.placeholder = inputPlaceholder;
      inp.value       = inputDefault;
      inp.style.display = 'block';
      setTimeout(() => inp.focus(), 100);
    } else {
      inp.style.display = 'none';
    }

    actions.forEach(({ label, cls, cb }) => {
      const btn = document.createElement('button');
      btn.className   = `btn ${cls || 'btn-secondary'}`;
      btn.textContent = label;
      btn.onclick     = cb;
      E.actions().appendChild(btn);
    });

    const ov = E.overlay();
    ov.style.display = 'flex';
    ov.setAttribute('aria-hidden', 'false');
    ov.onclick = ev => { if (ev.target === ov) close(); };

    if (_escFn) document.removeEventListener('keydown', _escFn);
    _escFn = ev => { if (ev.key === 'Escape') close(); };
    document.addEventListener('keydown', _escFn);

    // Focus first button
    const firstBtn = E.actions().querySelector('button');
    if (firstBtn) setTimeout(() => firstBtn.focus(), 120);
  }

  function close() {
    const ov = E.overlay();
    ov.style.display = 'none';
    ov.setAttribute('aria-hidden', 'true');
    if (_escFn) { document.removeEventListener('keydown', _escFn); _escFn = null; }
  }

  /* ── Public API ── */

  /** Info / neutral alert — resolves on OK. */
  function alert(title, msg = '', { icon = 'ℹ️', btnLabel = 'OK', btnCls = 'btn-ug' } = {}) {
    return new Promise(resolve => {
      _show({ icon, title, msg,
        actions: [{ label: btnLabel, cls: btnCls, cb: () => { close(); resolve(); } }] });
    });
  }

  /** Success alert. */
  function success(title, msg = '') {
    return alert(title, msg, { icon: '✅', btnLabel: 'Got it!', btnCls: 'btn-ug' });
  }

  /** Error alert. */
  function error(title, msg = '') {
    return alert(title, msg, { icon: '❌', btnLabel: 'OK', btnCls: 'btn-danger' });
  }

  /**
   * Confirm dialog — resolves true (confirmed) or false (cancelled).
   */
  function confirm(title, msg = '', {
    icon         = '⚠️',
    confirmLabel = 'Confirm',
    cancelLabel  = 'Cancel',
    confirmCls   = 'btn-danger',
  } = {}) {
    return new Promise(resolve => {
      _show({ icon, title, msg, actions: [
        { label: cancelLabel,  cls: 'btn-secondary', cb: () => { close(); resolve(false); } },
        { label: confirmLabel, cls: confirmCls,      cb: () => { close(); resolve(true);  } },
      ]});
    });
  }

  /**
   * Prompt dialog — resolves with the string entered, or null if cancelled.
   */
  function prompt(title, msg = '', {
    icon         = '📝',
    placeholder  = '',
    defaultValue = '',
    confirmLabel = 'Submit',
    cancelLabel  = 'Cancel',
    inputType    = 'text',
  } = {}) {
    return new Promise(resolve => {
      _show({ icon, title, msg, showInput: true, inputPlaceholder: placeholder, inputDefault: defaultValue, inputType,
        actions: [
          { label: cancelLabel,  cls: 'btn-secondary', cb: () => { close(); resolve(null); } },
          { label: confirmLabel, cls: 'btn-ug',        cb: () => { const v = E.input()?.value?.trim() ?? ''; close(); resolve(v); } },
        ],
      });
      // Submit on Enter
      E.input().onkeydown = ev => {
        if (ev.key === 'Enter') { const v = ev.target.value.trim(); close(); resolve(v); }
      };
    });
  }

  /** Spinner modal — call MODAL.close() when the async work is done. */
  function loading(msg = 'Please wait…') {
    const spinHTML = `<span style="display:inline-block;width:30px;height:30px;border:3px solid rgba(0,107,63,.3);border-top-color:var(--ug);border-radius:50%;animation:spin .7s linear infinite"></span>`;
    _show({ icon: spinHTML, title: msg, msg: '', actions: [] });
  }

  /**
   * Department picker — shows a <select> with all UG departments.
   * Resolves with the selected department string, or null on cancel.
   */
  function pickDepartment(title = 'Select your department') {
    return new Promise(resolve => {
      const opts = CONFIG.DEPARTMENTS.map(d => `<option value="${d}">${d}</option>`).join('');
      _show({
        icon: '🏛️', title,
        msg: `<select id="modal-dept-sel" style="width:100%;padding:10px 12px;border:1px solid var(--border2);border-radius:8px;font-size:14px;background:var(--surface);color:var(--text);margin-bottom:4px">
               <option value="">Choose department…</option>${opts}
              </select>`,
        actions: [
          { label: 'Cancel', cls: 'btn-secondary', cb: () => { close(); resolve(null); } },
          { label: 'Select', cls: 'btn-ug',        cb: () => { const v = el('modal-dept-sel')?.value || ''; close(); resolve(v || null); } },
        ],
      });
    });
  }

  return { alert, success, error, confirm, prompt, loading, pickDepartment, close };
})();
