/* ═══════════════════════════════════════════════
   LEC — Lecturer & TA dashboard logic
   Manages sessions, real-time attendance,
   records, Excel reports, and TA management.
═══════════════════════════════════════════════ */
'use strict';

const LEC = (() => {
  /* Private state */
  const S = {
    session:     null,
    locOn:       true,
    lecLat:      null,
    lecLng:      null,
    locAcquired: false,
    tickTimer:   null,
    unsubRec:    null,
    unsubBlk:    null,
  };

  /* ── Tab switching ── */
  function tab(name) {
    document.querySelectorAll('#view-lecturer .tab')
      .forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('#view-lecturer .tab-page')
      .forEach(p => p.classList.toggle('active', p.id === `lec-pg-${name}`));
    if (name === 'records') renderRecords();
    if (name === 'reports') renderReports();
    if (name === 'tas')     renderTAs();
  }

  /* ── Reset form state — called between sessions ── */
  function resetForm() {
    UI.Q('lec-setup').style.display  = 'block';
    UI.Q('lec-active').style.display = 'none';
    UI.Q('qr-box').innerHTML          = '';
    if (UI.Q('l-blk-wrap')) UI.Q('l-blk-wrap').style.display = 'none';
    UI.Q('l-code').value   = '';
    UI.Q('l-course').value = '';
    S.locOn = true; S.locAcquired = false; S.lecLat = null; S.lecLng = null;
    UI.Q('loc-tog').classList.add('on');
    UI.Q('loc-lbl').textContent = 'Location fence enabled';
    const lr = UI.Q('loc-result'); if (lr) { lr.className = ''; lr.innerHTML = ''; }
    UI.Q('get-loc-btn').disabled    = false;
    UI.Q('get-loc-btn').textContent = '📍 Get my current location';
    UI.Q('gen-btn').disabled        = true;
    UI.Q('gen-hint').style.display  = 'block';
  }

  /* ── Location fence toggle ── */
  function toggleFence() {
    S.locOn = !S.locOn;
    UI.Q('loc-tog').classList.toggle('on', S.locOn);
    UI.Q('loc-lbl').textContent = S.locOn ? 'Location fence enabled' : 'Location fence disabled';
    if (!S.locOn) { UI.Q('gen-btn').disabled = false; UI.Q('gen-hint').style.display = 'none'; }
    else if (!S.locAcquired) { UI.Q('gen-btn').disabled = true; UI.Q('gen-hint').style.display = 'block'; }
  }

  /* ── Step 1: Get GPS ── */
  function getLoc() {
    const btn = UI.Q('get-loc-btn'), res = UI.Q('loc-result');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Getting location…';
    res.className = 'loc-result'; res.innerHTML = '<div class="loc-r-dot pulsing"></div> Acquiring GPS position…';
    if (!navigator.geolocation) { _demoLoc(); return; }
    navigator.geolocation.getCurrentPosition(
      pos => { S.lecLat = pos.coords.latitude; S.lecLng = pos.coords.longitude; S.locAcquired = true; _locOK(pos.coords.accuracy); },
      ()  => _demoLoc(),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }
  function _demoLoc() {
    S.lecLat = 5.6505 + (Math.random()-.5)*.001;
    S.lecLng = -0.1875 + (Math.random()-.5)*.001;
    S.locAcquired = true; _locOK(null);
  }
  function _locOK(acc) {
    const btn = UI.Q('get-loc-btn'), res = UI.Q('loc-result');
    res.className = 'loc-result ok';
    res.innerHTML = `<div class="loc-r-dot"></div> 📍 ${S.lecLat.toFixed(5)}, ${S.lecLng.toFixed(5)}${acc?` (±${Math.round(acc)}m)`:' (demo)'} — Location set ✓`;
    btn.disabled = false; btn.textContent = '🔄 Refresh location';
    UI.Q('gen-btn').disabled = false; UI.Q('gen-hint').style.display = 'none';
  }

  /* ── Step 2: Start session ── */
  async function startSession() {
    const code    = UI.Q('l-code')?.value.trim().toUpperCase();
    const course  = UI.Q('l-course')?.value.trim();
    const lecName = UI.Q('l-lecname')?.value.trim();
    const mins    = +(UI.Q('l-dur')?.value || 60);
    UI.Q('l-code').classList.toggle('err', !code);
    UI.Q('l-course').classList.toggle('err', !course);
    if (!code || !course) return;
    if (S.locOn && !S.locAcquired) {
      await MODAL.alert('Location required', 'Please get your classroom location first (Step 1).');
      return;
    }
    UI.btnLoad('gen-btn', true);
    try {
      const user = AUTH.getSession();
      // Session conflict check: same course code already active for this lecturer
      const allSess = await DB.SESSION.byLec(user.id || user.uid);
      if (allSess.find(s => s.courseCode === code && s.active)) {
        UI.btnLoad('gen-btn', false, 'Step 2 — Generate QR code');
        await MODAL.error('Session conflict', `A session for ${code} is already active. End it first.`);
        return;
      }
      const token  = UI.makeToken(20);
      const sessId = token.slice(0, 12);
      S.session = {
        id: sessId, token,
        courseCode: code, courseName: course,
        lecturer: lecName, lecId: user.lecId || '',
        lecFbId: user.id || user.uid || '',
        department: user.department || '',
        date: UI.todayStr(),
        expiresAt: Date.now() + mins * 60000, durationMins: mins,
        lat: S.locOn ? S.lecLat : null,
        lng: S.locOn ? S.lecLng : null,
        radius: S.locOn ? +(UI.Q('l-radius')?.value || 100) : null,
        locEnabled: S.locOn,
        active: true, createdAt: Date.now(),
      };
      await DB.SESSION.set(sessId, S.session);
      _buildActiveUI(lecName, mins);
    } catch (err) {
      UI.btnLoad('gen-btn', false, 'Step 2 — Generate QR code');
      await MODAL.error('Could not start session', err.message);
    }
  }

  function _buildActiveUI(lecName, mins) {
    const s = S.session;
    UI.Q('l-si-code').textContent   = s.courseCode;
    UI.Q('l-si-course').textContent = s.courseName;
    UI.Q('l-si-lec').textContent    = lecName;
    UI.Q('l-si-date').textContent   = s.date;
    UI.Q('l-si-lecid').textContent  = s.lecId;
    UI.Q('l-si-id').textContent     = s.id;
    UI.Q('l-si-dur').textContent    = UI.fmtDur(mins);
    UI.Q('sec-pills').innerHTML = [
      { l:'1 device/sign-in', on:true },
      { l:'Fingerprint scan',  on:true },
      { l:'Unique Student ID', on:true },
      { l:'Location fence',    on:s.locEnabled },
      { l:'Time-limited QR',   on:true },
    ].map(p=>`<span class="spill ${p.on?'on':'off'}">${p.on?'✓':'–'} ${p.l}</span>`).join('');

    const lc = UI.Q('l-loc-card');
    if (s.locEnabled && s.lat) {
      lc.className = 'strip strip-teal';
      UI.Q('l-lfc-title').textContent  = `Location fence — within ${s.radius}m`;
      UI.Q('l-lfc-detail').textContent = `Anchor: ${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}`;
    } else {
      lc.className = 'strip strip-gray';
      UI.Q('l-lfc-title').textContent  = 'Location check disabled';
      UI.Q('l-lfc-detail').textContent = '';
    }

    // Build QR — full session data in URL, works offline on any device
    UI.Q('qr-box').innerHTML = ''; UI.Q('qr-box').style.opacity = '1';
    const payload = UI.b64e(JSON.stringify({
      id:s.id, token:s.token, code:s.courseCode, course:s.courseName,
      date:s.date, expiresAt:s.expiresAt,
      lat:s.lat, lng:s.lng, radius:s.radius, locEnabled:s.locEnabled,
    }));
    const qrUrl = `${CONFIG.SITE_URL}?ci=${payload}`;
    new QRCode(UI.Q('qr-box'), { text:qrUrl, width:220, height:220, colorDark:'#1a1a18', colorLight:'#ffffff', correctLevel:QRCode.CorrectLevel.M });

    UI.Q('lec-setup').style.display  = 'none';
    UI.Q('lec-active').style.display = 'block';
    UI.Q('live-csv-btn').style.display = 'none';
    UI.btnLoad('gen-btn', false, 'Step 2 — Generate QR code');

    // Attach real-time listeners
    stopTimers();
    S.unsubRec = DB.SESSION.listenRecords(s.id, recs => {
      _renderAtt(recs);
      if (recs.length > 0) UI.Q('live-csv-btn').style.display = 'inline-block';
    });
    S.unsubBlk = DB.SESSION.listenBlocked(s.id, _renderBlk);
    _tick(); S.tickTimer = setInterval(_tick, 1000);
  }

  function _tick() {
    if (!S.session) return;
    const rem = Math.max(0, S.session.expiresAt - Date.now()), el = UI.Q('l-cd');
    if (rem === 0) {
      el.textContent = 'Session expired'; el.className = 'countdown exp';
      UI.Q('qr-box').style.opacity = '0.3';
      clearInterval(S.tickTimer); _autoEnd(); return;
    }
    const h = Math.floor(rem/3600000), m = Math.floor((rem%3600000)/60000), ss = Math.floor((rem%60000)/1000);
    el.textContent = `Expires in ${h>0?h+'h '+UI.pad(m)+'m '+UI.pad(ss)+'s':m+':'+UI.pad(ss)}`;
    el.className   = 'countdown ' + (rem < 180000 ? 'warn' : 'ok');
  }

  function _renderAtt(records) {
    if (!Array.isArray(records)) records = [];
    UI.Q('l-att-count').textContent = records.length;
    UI.Q('l-att-list').innerHTML = records.length
      ? records.map(r => `<div class="att-item">
          <div class="att-dot"></div>
          <span class="att-name">${UI.esc(r.name)}</span>
          <span class="att-sid">${UI.esc(r.studentId)}</span>
          <span class="pill pill-gray" title="${UI.esc(r.fingerprint)}">🔏 ${UI.esc((r.fingerprint||'').slice(0,8))}</span>
          ${r.locNote?`<span class="pill pill-teal">📍 ${UI.esc(r.locNote)}</span>`:''}
          <span class="att-time">${UI.esc(r.time)}</span>
        </div>`).join('')
      : '<div class="att-empty">Waiting for students to check in…</div>';
  }

  function _renderBlk(blocked) {
    if (!Array.isArray(blocked)) blocked = [];
    const w = UI.Q('l-blk-wrap'); if (!w) return;
    if (!blocked.length) { w.style.display = 'none'; return; }
    w.style.display = 'block';
    UI.Q('l-blk-count').textContent = blocked.length;
    UI.Q('l-blk-list').innerHTML = blocked.map(b =>
      `<div class="blk-item"><span><strong>${UI.esc(b.name)}</strong> (${UI.esc(b.studentId)}) — ${UI.esc(b.reason)}</span>
       <span style="color:var(--text4);white-space:nowrap">${UI.esc(b.time)}</span></div>`).join('');
  }

  async function _autoEnd() {
    if (!S.session) return;
    await DB.SESSION.update(S.session.id, { active:false, endedAt:Date.now() });
    const recs = await DB.SESSION.get(S.session.id).then(s=>Object.values(s?.records||{}));
    const blks = await DB.SESSION.get(S.session.id).then(s=>Object.values(s?.blocked||{}));
    await DB.BACKUP.save(S.session.lecId, S.session.id, { session:S.session, records:recs, blocked:blks, savedAt:new Date().toISOString() });
    S.session = null;
  }

  /* ── End session ── */
  async function endSession() {
    const ok = await MODAL.confirm('End session?','All records will be saved and backed up to the admin database.',
      { icon:'🛑', confirmLabel:'End session', confirmCls:'btn-danger' });
    if (!ok) return;
    stopTimers();
    try {
      const recs = await DB.SESSION.get(S.session.id).then(s=>Object.values(s?.records||{}));
      const blks = await DB.SESSION.get(S.session.id).then(s=>Object.values(s?.blocked||{}));
      await DB.SESSION.update(S.session.id, { active:false, endedAt:Date.now() });
      await DB.BACKUP.save(S.session.lecId, S.session.id, { session:S.session, records:recs, blocked:blks, savedAt:new Date().toISOString() });
      await MODAL.success('Session ended','All records saved and backed up.');
    } catch (err) { await MODAL.error('Error', err.message); }
    S.session = null;
    resetForm();
  }

  function stopTimers() {
    clearInterval(S.tickTimer); S.tickTimer = null;
    if (S.unsubRec) { S.unsubRec(); S.unsubRec = null; }
    if (S.unsubBlk) { S.unsubBlk(); S.unsubBlk = null; }
  }

  /* ── Download QR ── */
  function downloadQR() {
    const canvas = UI.Q('qr-box').querySelector('canvas');
    const img    = UI.Q('qr-box').querySelector('img');
    const a = document.createElement('a');
    if (canvas)   a.href = canvas.toDataURL('image/png');
    else if (img) a.href = img.src;
    else { MODAL.alert('QR not ready','Generate a session first.'); return; }
    a.download = `QR_${S.session?.courseCode}_${S.session?.date}.png`;
    a.click();
  }

  /* ── Export live session CSV ── */
  async function exportLiveCSV() {
    if (!S.session) return;
    const data = await DB.SESSION.get(S.session.id);
    const recs = Object.values(data?.records || {});
    const rows = [['Name','Student ID','Fingerprint','Location','Time','Course','Lecturer','Lecturer ID','Date']];
    recs.forEach(r => rows.push([r.name, r.studentId, (r.fingerprint||'').slice(0,16), r.locNote||'', r.time, S.session.courseCode, S.session.lecturer, S.session.lecId, S.session.date]));
    UI.dlCSV(rows, `ATT_${S.session.courseCode}_LIVE`);
  }

  /* ── My Records tab ── */
  async function renderRecords() {
    const el = UI.Q('records-list');
    el.innerHTML = '<div class="att-empty">Loading…</div>';
    try {
      const user = AUTH.getSession();
      const uid  = user?.id || user?.uid;
      const all  = await DB.SESSION.byLec(uid);
      const sessions = all.filter(s => !s.deletedByLec).sort((a,b) => b.createdAt-a.createdAt);
      if (!sessions.length) { el.innerHTML = '<div class="no-rec">No completed sessions yet.</div>'; return; }
      el.innerHTML = sessions.map(s => {
        const recs = Object.values(s.records || {});
        const sp   = s.active ? `<span class="pill pill-teal">active</span>` : `<span class="pill pill-gray">ended</span>`;
        return `<div class="sess-card"><div class="sc-hdr"><div>
          <div class="sc-title">${UI.esc(s.courseCode)} — ${UI.esc(s.courseName)} ${sp}</div>
          <div class="sc-meta">${UI.esc(s.date)} · ${recs.length} present</div>
        </div><div class="sc-actions">
          <button class="btn btn-secondary btn-sm" onclick="LEC.exportSessCSV('${s.id}')">CSV</button>
          <button class="btn btn-danger btn-sm" onclick="LEC.deleteSess('${s.id}')">Del</button>
        </div></div>
        ${recs.slice(0,5).map(r=>`<div class="rec-row"><span class="rec-name">${UI.esc(r.name)}</span><span class="rec-sid">${UI.esc(r.studentId)}</span><span class="rec-time">${UI.esc(r.time)}</span></div>`).join('')}
        ${recs.length>5?`<div style="font-size:11px;color:var(--text4);padding:4px 0">…${recs.length-5} more</div>`:''}
        </div>`;
      }).join('');
    } catch (err) { el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`; }
  }

  async function deleteSess(id) {
    const ok = await MODAL.confirm('Delete session?','Removed from your view only — admin backup preserved.',{ confirmCls:'btn-danger' });
    if (!ok) return;
    await DB.SESSION.update(id, { deletedByLec:true });
    renderRecords();
  }

  async function exportSessCSV(id) {
    const s = await DB.SESSION.get(id); if (!s) return;
    const recs = Object.values(s.records || {}), blks = Object.values(s.blocked || {});
    if (!recs.length) { MODAL.alert('No records','No check-ins to export.'); return; }
    const rows = [['Name','Student ID','Fingerprint','Location','Time','Course Code','Course','Lecturer','Lecturer ID','Date']];
    recs.forEach(r => rows.push([r.name, r.studentId, (r.fingerprint||'').slice(0,16), r.locNote||'', r.time, s.courseCode, s.courseName, s.lecturer, s.lecId, s.date]));
    if (blks.length) { rows.push([]); rows.push(['--- BLOCKED ---']); blks.forEach(b=>rows.push([b.name,b.studentId,b.reason,b.time])); }
    UI.dlCSV(rows, `ATT_${s.courseCode}_${s.date}_${s.id}`);
  }

  /* ── Reports tab — Excel with 2 sheets per course ── */
  async function renderReports() {
    const el = UI.Q('reports-list');
    el.innerHTML = '<div class="att-empty">Loading…</div>';
    try {
      const user = AUTH.getSession();
      const all  = (await DB.SESSION.byLec(user?.id||user?.uid)).filter(s=>!s.deletedByLec);
      if (!all.length) { el.innerHTML = '<div class="no-rec">No sessions yet.</div>'; return; }
      const grouped = {};
      all.forEach(s => {
        if (!grouped[s.courseCode]) grouped[s.courseCode] = { code:s.courseCode, name:s.courseName, sessions:[] };
        grouped[s.courseCode].sessions.push(s);
      });
      el.innerHTML = Object.values(grouped).map(g => {
        const total = g.sessions.reduce((n,s) => n+Object.keys(s.records||{}).length, 0);
        return `<div class="sess-card"><div class="sc-hdr"><div>
          <div class="sc-title">${UI.esc(g.code)} — ${UI.esc(g.name)}</div>
          <div class="sc-meta">${g.sessions.length} sessions · ${total} total check-ins</div>
        </div><div class="sc-actions">
          <button class="btn btn-ug btn-sm" onclick="LEC.exportCourseXL('${UI.esc(g.code)}')">⬇ Excel</button>
          <button class="btn btn-secondary btn-sm" onclick="LEC.exportCourseCSV('${UI.esc(g.code)}')">⬇ CSV</button>
        </div></div></div>`;
      }).join('');
    } catch (err) { el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`; }
  }

  async function exportCourseXL(code) {
    MODAL.loading('Preparing Excel…');
    try {
      const user = AUTH.getSession();
      const all  = (await DB.SESSION.byLec(user?.id||user?.uid)).filter(s=>s.courseCode===code&&!s.deletedByLec);
      if (!all.length) { MODAL.close(); MODAL.alert('No data','No sessions for this course.'); return; }
      const wb = XLSX.utils.book_new();
      // Sheet 1 — Full attendance list
      const r1 = [['Date','Session ID','Student Name','Student ID','Fingerprint','Location','Check-in Time','Course Code','Course Name','Lecturer','Lecturer ID']];
      all.forEach(s => {
        const recs = Object.values(s.records||{});
        if (!recs.length) r1.push([s.date,s.id,'(no check-ins)','','','','',s.courseCode,s.courseName,s.lecturer,s.lecId]);
        else recs.forEach(r=>r1.push([s.date,s.id,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.courseCode,s.courseName,s.lecturer,s.lecId]));
      });
      const ws1 = XLSX.utils.aoa_to_sheet(r1); ws1['!cols']=r1[0].map(()=>({wch:20}));
      XLSX.utils.book_append_sheet(wb,ws1,'Attendance List');
      // Sheet 2 — Frequency per student
      const freq = {};
      all.forEach(s => Object.values(s.records||{}).forEach(r => {
        const k = r.studentId.toUpperCase().trim();
        if (!freq[k]) freq[k]={sid:r.studentId,name:r.name,count:0,dates:[]};
        freq[k].count++; freq[k].dates.push(s.date);
      }));
      const r2 = [['Student ID','Student Name','Sessions Attended','Total Sessions','Attendance %','Session Dates']];
      Object.values(freq).sort((a,b)=>b.count-a.count).forEach(f=>r2.push([f.sid,f.name,f.count,all.length,Math.round(f.count/all.length*100)+'%',f.dates.join(', ')]));
      const ws2 = XLSX.utils.aoa_to_sheet(r2); ws2['!cols']=r2[0].map(()=>({wch:22}));
      XLSX.utils.book_append_sheet(wb,ws2,'Attendance Frequency');
      XLSX.writeFile(wb, `UG_ATT_${code}_${user?.lecId||''}.xlsx`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  async function exportCourseCSV(code) {
    const user = AUTH.getSession();
    const all  = (await DB.SESSION.byLec(user?.id||user?.uid)).filter(s=>s.courseCode===code&&!s.deletedByLec);
    const rows = [['Date','Student Name','Student ID','Fingerprint','Location','Time','Course Code','Course','Lecturer','Lecturer ID']];
    all.forEach(s => Object.values(s.records||{}).forEach(r=>rows.push([s.date,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.courseCode,s.courseName,s.lecturer,s.lecId])));
    UI.dlCSV(rows, `UG_ATT_${code}`);
  }

  /* ── Teaching Assistants tab ── */
  async function renderTAs() {
    const el = UI.Q('ta-list'); if (!el) return;
    el.innerHTML = '<div class="att-empty">Loading…</div>';
    try {
      const user = AUTH.getSession();
      const all  = await DB.TA.getAll();
      const mine = all.filter(ta => ta.lecturers?.includes(user?.id||user?.uid));
      if (UI.Q('ta-count')) UI.Q('ta-count').textContent = mine.length;
      if (!mine.length) { el.innerHTML = '<div class="no-rec">No TAs added yet.</div>'; return; }
      el.innerHTML = mine.map(ta => `
        <div class="att-item">
          <div class="att-dot" style="background:var(--teal)"></div>
          <span class="att-name">${UI.esc(ta.name||'(pending registration)')}</span>
          <span class="att-sid">${UI.esc(ta.email)}</span>
          <span class="pill ${ta.status==='active'?'pill-teal':'pill-gray'}">${ta.status||'pending'}</span>
          <button class="btn btn-danger btn-sm" onclick="LEC.removeTA('${ta.id}')">Remove</button>
        </div>`).join('');
    } catch (err) { el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`; }
  }

  async function inviteTA() {
    const emailEl = UI.Q('ta-email-input');
    const email   = emailEl?.value.trim().toLowerCase();
    UI.clrAlert('ta-add-alert');
    if (!email) return UI.setAlert('ta-add-alert','Enter the TA\'s UG student email.');
    if (!UI.isTAEmail(email)) return UI.setAlert('ta-add-alert','Email must end with @st.ug.edu.gh');
    UI.btnLoad('ta-invite-btn', true);
    try {
      const user = AUTH.getSession();
      const code = UI.makeCode();
      const key  = UI.makeToken();
      await DB.TA.setInvite(key, {
        code, toEmail: email, lecturerId: user?.id||user?.uid,
        createdAt: Date.now(), expiresAt: Date.now() + 48*3600*1000, usedAt: null,
      });
      emailEl.value = '';
      UI.btnLoad('ta-invite-btn', false, 'Send invite');
      const signupLink = `${CONFIG.SITE_URL}?code=${code}#ta-signup`;
      await MODAL.success('Invite code generated!',
        `<strong>Code: ${code}</strong><br/><br/>Share this code and link with the TA:<br/>
         <span style="font-size:12px;word-break:break-all;font-family:monospace">${signupLink}</span><br/><br/>
         <em>Code expires in 48 hours.</em>`);
      renderTAs();
    } catch (err) {
      UI.setAlert('ta-add-alert', err.message || 'Failed to generate invite.');
    } finally {
      UI.btnLoad('ta-invite-btn', false, 'Send invite');
    }
  }

  async function removeTA(taId) {
    const ok = await MODAL.confirm('Remove Teaching Assistant?','They will lose access to your dashboard.',{ confirmCls:'btn-danger' });
    if (!ok) return;
    try {
      const user = AUTH.getSession();
      const ta   = await DB.TA.get(taId);
      if (!ta) return;
      const lecs = (ta.lecturers||[]).filter(id => id !== (user?.id||user?.uid));
      await DB.TA.update(taId, { lecturers: lecs });
      renderTAs();
    } catch (err) { MODAL.error('Error', err.message); }
  }

  return {
    tab, resetForm, toggleFence, getLoc, startSession, endSession,
    downloadQR, exportLiveCSV, stopTimers,
    renderRecords, deleteSess, exportSessCSV,
    renderReports, exportCourseXL, exportCourseCSV,
    renderTAs, inviteTA, removeTA,
    getSession: () => S.session,
  };
})();
