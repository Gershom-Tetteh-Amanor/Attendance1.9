/* ═══════════════════════════════════════════════
   STU — Student check-in module
   Single Responsibility: student check-in flow only.
   • Decodes session from QR URL (works fully offline)
   • Captures browser fingerprint, displayed on-screen
   • Validates location fence
   • Writes check-in directly to Firebase (no backend needed)
═══════════════════════════════════════════════ */
'use strict';

const STU = (() => {
  /* Private state */
  const S = {
    session:     null,
    cdTimer:     null,
    stuLat:      null,
    stuLng:      null,
    fingerprint: null,
  };

  /* ── Initialise from QR URL parameter ── */
  async function init(ciParam) {
    try {
      const data = JSON.parse(UI.b64d(decodeURIComponent(ciParam)));
      _hideAll();
      if (!data?.id || !data?.token) {
        _invalid('Invalid QR code', 'Malformed QR code. Ask your lecturer to generate a new one.');
        return;
      }
      if (Date.now() > data.expiresAt) {
        _invalid('Session expired', `The sign-in window for <strong>${UI.esc(data.code)}</strong> has closed. Ask your lecturer to restart the session.`);
        return;
      }
      S.session = data;
      // Populate session summary
      UI.Q('s-code').textContent   = data.code;
      UI.Q('s-course').textContent = data.course;
      UI.Q('s-date').textContent   = data.date;
      UI.Q('stu-form').style.display = 'block';
      // Location row visibility
      if (data.locEnabled && data.lat != null) {
        UI.Q('loc-btn-row').style.display = 'flex';
        UI.Q('no-loc-row').style.display  = 'none';
        _setLocStatus('idle', 'Location required — tap to get your location');
      } else {
        UI.Q('loc-btn-row').style.display = 'none';
        UI.Q('no-loc-row').style.display  = 'block';
        _setLocStatus('idle', 'Location not required for this session');
      }
      // Countdown
      _cdTick();
      clearInterval(S.cdTimer);
      S.cdTimer = setInterval(_cdTick, 1000);
    } catch (e) {
      console.error(e);
      _hideAll();
      _invalid('Could not read QR code', 'Please scan again or ask your lecturer for a new one.');
    }
  }

  function _hideAll() {
    ['loading','invalid','done'].forEach(n => UI.Q('stu-'+n)?.classList.remove('show'));
    const f = UI.Q('stu-form'); if (f) f.style.display = 'none';
  }

  function _invalid(title, msg) {
    clearInterval(S.cdTimer); S.cdTimer = null;
    UI.Q('stu-invalid').classList.add('show');
    UI.Q('inv-title').textContent = title;
    UI.Q('inv-msg').innerHTML     = msg;
  }

  function _cdTick() {
    if (!S.session) return;
    const rem = Math.max(0, S.session.expiresAt - Date.now());
    const el  = UI.Q('s-cd');
    if (!el) return;
    if (rem === 0) {
      el.textContent = 'Session expired'; el.className = 'countdown exp';
      clearInterval(S.cdTimer); S.cdTimer = null;
      _invalid('Session expired', 'The sign-in window has closed.');
      return;
    }
    const h  = Math.floor(rem/3600000);
    const m  = Math.floor((rem%3600000)/60000);
    const s  = Math.floor((rem%60000)/1000);
    el.textContent = h > 0 ? `${h}h ${UI.pad(m)}m ${UI.pad(s)}s left` : `${m}:${UI.pad(s)} left`;
    el.className   = 'countdown ' + (rem < 180000 ? 'warn' : 'ok');
  }

  /* ── Fingerprint capture ──
     Collects browser signals and hashes them into a unique device ID.
     The full hash is displayed on-screen for lecturer verification.
  ── */
  async function captureFingerprint() {
    const area   = UI.Q('fp-scan-area');
    const status = UI.Q('fp-status');
    const btn    = UI.Q('fp-btn');
    const icon   = UI.Q('fp-icon');

    area.classList.remove('done');
    area.classList.add('capturing');
    if (icon)   icon.textContent   = '⏳';
    if (status) status.textContent = 'Capturing fingerprint… please wait';
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Capturing…';

    // Short UX pause so the user sees the transition
    await new Promise(r => setTimeout(r, 700));

    /* ── Collect browser signals ── */
    const signals = [
      navigator.userAgent,
      navigator.language,
      (navigator.languages || []).join(','),
      `${screen.width}x${screen.height}x${screen.colorDepth}x${screen.pixelDepth}`,
      new Date().getTimezoneOffset(),
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      navigator.hardwareConcurrency || 0,
      navigator.deviceMemory || 0,
      navigator.platform    || '',
      navigator.vendor      || '',
      String(navigator.cookieEnabled),
      String(typeof window.indexedDB !== 'undefined'),
      String(typeof window.sessionStorage !== 'undefined'),
    ];

    /* Canvas fingerprint */
    try {
      const cv = document.createElement('canvas');
      cv.width = 240; cv.height = 48;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#006b3f';
      ctx.fillRect(0, 0, 240, 48);
      ctx.font = '14px Arial, sans-serif';
      ctx.fillStyle = '#fcd116';
      ctx.fillText('UG QR Attendance – unique device', 8, 30);
      signals.push(cv.toDataURL());
    } catch {}

    /* WebGL fingerprint */
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        if (info) {
          signals.push(gl.getParameter(info.UNMASKED_VENDOR_WEBGL));
          signals.push(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
        }
      }
    } catch {}

    const raw = signals.join('|||');

    /* FNV-1a double-pass hash */
    let h1 = 0x811c9dc5, h2 = 0x6b3a9559;
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c; h2 = Math.imul(h2, 0x00000193) >>> 0;
    }
    for (let i = raw.length - 1; i >= 0; i--) {
      const c = raw.charCodeAt(i);
      h1 ^= (c << 5) ^ h2; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c << 3) ^ h1; h2 = Math.imul(h2, 0x00000193) >>> 0;
    }
    S.fingerprint = (h1>>>0).toString(16).padStart(8,'0') + (h2>>>0).toString(16).padStart(8,'0');

    /* Update UI to show fingerprint on screen */
    area.classList.remove('capturing');
    area.classList.add('done');
    if (icon)   icon.textContent   = '✅';
    if (status) status.textContent = 'Fingerprint captured ✓';

    const fpResult = UI.Q('fp-result');
    const fpVal    = UI.Q('fp-val');
    if (fpVal)    fpVal.textContent = S.fingerprint;
    if (fpResult) fpResult.style.display = 'block';

    btn.disabled = false;
    btn.textContent = '🔄 Re-capture';
  }

  /* ── Get student location ── */
  function getLocation() {
    _setLocStatus('busy', 'Fetching your location…');
    if (!navigator.geolocation) { _simLoc(); return; }
    navigator.geolocation.getCurrentPosition(
      pos => {
        S.stuLat = pos.coords.latitude;
        S.stuLng = pos.coords.longitude;
        _setLocStatus('ok', `Location acquired: ${S.stuLat.toFixed(5)}, ${S.stuLng.toFixed(5)}`);
      },
      () => _simLoc(),
      { timeout: 10000, maximumAge: 0 }
    );
  }

  function _simLoc() {
    /* Simulate a location near the session anchor (demo only) */
    const inside = Math.random() > 0.3;
    const base   = S.session?.lat ? [S.session.lat, S.session.lng] : [5.6505, -0.1875];
    const d      = inside ? 0.0003 : 0.004;
    S.stuLat = base[0] + (Math.random() - 0.5) * d * 2;
    S.stuLng = base[1] + (Math.random() - 0.5) * d * 2;
    _setLocStatus('ok', `Location acquired (demo): ${S.stuLat.toFixed(5)}, ${S.stuLng.toFixed(5)}`);
  }

  function _setLocStatus(cls, msg) {
    const b = UI.Q('ls-box'); if (!b) return;
    b.className = 'loc-status ' + cls;
    UI.Q('ls-text').textContent = msg;
  }

  /* ── Check in ── */
  async function checkIn() {
    const nameEl = UI.Q('s-name');
    const sidEl  = UI.Q('s-sid');
    const name   = nameEl?.value.trim();
    const sid    = sidEl?.value.trim();

    /* Clear previous results */
    nameEl?.classList.remove('err');
    sidEl?.classList.remove('err');
    UI.Q('res-ok').style.display  = 'none';
    UI.Q('res-err').style.display = 'none';

    /* Validate */
    if (!S.fingerprint) { _err('Fingerprint required — tap "Capture fingerprint" first (Step 1).'); return; }
    if (!name) { nameEl?.classList.add('err'); _err('Please enter your full name.'); return; }
    if (!sid)  { sidEl?.classList.add('err');  _err('Student ID is required.'); return; }
    if (!S.session) { _err('No session loaded. Please scan the QR code again.'); return; }
    if (Date.now() > S.session.expiresAt) { _err('This session has expired.'); return; }

    /* Disable buttons */
    ['ci-btn','ci-btn-loc'].forEach(id => {
      const b = UI.Q(id);
      if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Checking in…'; }
    });

    const sessId = S.session.id;
    const normSid = sid.toUpperCase().trim();

    try {
      /* ── Duplicate device check ── */
      if (await DB.SESSION.hasDevice(sessId, S.fingerprint)) {
        const recs = await _getRecords(sessId);
        const who  = recs.find(r => r.fingerprint === S.fingerprint);
        await DB.SESSION.pushBlocked(sessId, {
          name, studentId: sid,
          reason: `Device already used by ${who?.name || 'another student'}`,
          time: UI.nowTime(),
        });
        _err(`This device already checked in${who ? ' as ' + who.name : ''}. One device per session.`);
        _resetBtns(); return;
      }

      /* ── Duplicate student ID check ── */
      if (await DB.SESSION.hasSid(sessId, normSid)) {
        const recs = await _getRecords(sessId);
        const who  = recs.find(r => r.studentId.toUpperCase() === normSid);
        await DB.SESSION.pushBlocked(sessId, {
          name, studentId: sid,
          reason: `Student ID already used by ${who?.name || 'another student'}`,
          time: UI.nowTime(),
        });
        sidEl?.classList.add('err');
        _err(`Student ID "${sid}" already registered${who ? ' under ' + who.name : ''}.`);
        _resetBtns(); return;
      }

      /* ── Duplicate name check ── */
      const existing = await _getRecords(sessId);
      if (existing.find(r => r.name.toLowerCase() === name.toLowerCase())) {
        await DB.SESSION.pushBlocked(sessId, {
          name, studentId: sid, reason: 'Name already checked in', time: UI.nowTime(),
        });
        _err(`${name} has already checked in this session.`);
        _resetBtns(); return;
      }

      /* ── Location fence check ── */
      let locNote = '';
      if (S.session.locEnabled && S.session.lat != null) {
        if (S.stuLat === null) {
          _err('Location required — tap "Get my location" first.');
          _resetBtns(); return;
        }
        const dist = UI.haversine(S.stuLat, S.stuLng, S.session.lat, S.session.lng);
        if (dist > S.session.radius) {
          await DB.SESSION.pushBlocked(sessId, {
            name, studentId: sid,
            reason: `Too far: ${dist}m (limit ${S.session.radius}m)`,
            time: UI.nowTime(),
          });
          _err(`You are ${dist}m from the classroom. Must be within ${S.session.radius}m.`);
          _resetBtns(); return;
        }
        locNote = `${dist}m`;
      }

      /* ── Write check-in ── */
      await Promise.all([
        DB.SESSION.addDevice(sessId, S.fingerprint),
        DB.SESSION.addSid(sessId, normSid),
        DB.SESSION.pushRecord(sessId, {
          name,
          studentId:   sid,
          fingerprint: S.fingerprint,
          locNote,
          time:       UI.nowTime(),
          checkedAt:  Date.now(),
        }),
      ]);

      /* ── Done state ── */
      clearInterval(S.cdTimer); S.cdTimer = null;
      _hideAll();
      UI.Q('stu-done').classList.add('show');
      UI.Q('done-msg').textContent =
        `Attendance for ${S.session.code} — ${S.session.course} on ${S.session.date} recorded successfully.`;

    } catch (err) {
      _err('Error: ' + (err.message || 'Something went wrong. Please try again.'));
      _resetBtns();
    }
  }

  /* ── Helpers ── */
  async function _getRecords(sessId) {
    const data = await DB.SESSION.get(sessId);
    return data?.records ? Object.values(data.records) : [];
  }

  function _err(msg) {
    const el = UI.Q('res-err');
    if (!el) return;
    el.innerHTML = `<strong>✗ Check-in failed</strong><br>${UI.esc(msg)}`;
    el.style.display = 'block';
  }

  function _resetBtns() {
    ['ci-btn','ci-btn-loc'].forEach(id => {
      const b = UI.Q(id);
      if (b) { b.disabled = false; b.textContent = 'Check in'; }
    });
  }

  return { init, captureFingerprint, getLocation, checkIn };
})();
