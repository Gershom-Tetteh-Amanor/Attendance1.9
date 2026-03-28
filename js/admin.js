/* ═══════════════════════════════════════════════
   ADMIN — Super admin + co-admin dashboard logic
   SOLID:
   • SADM handles super admin only
   • CADM handles co-admin only
   • Both delegate all DB work to db.js
   • All UI pop-ups go through modal.js
═══════════════════════════════════════════════ */
'use strict';

/* ══════════════════════════════════════════════
   SUPER ADMIN
══════════════════════════════════════════════ */
const SADM = (() => {
  /* ── Tab router ── */
  const TABS = {
    ids:      renderIDs,
    lecturers:renderLecturers,
    sessions: renderSessions,
    database: renderDatabase,
    coadmins: renderCoAdmins,
    settings: renderSettings,
  };

  function tab(name) {
    document.querySelectorAll('#view-sadmin .tab').forEach(t => {
      const label = t.textContent.trim().toLowerCase().replace(/\s+/g,'').replace(/[^a-z]/g,'');
      t.classList.toggle('active', label.startsWith(name));
    });
    const el = document.getElementById('sadm-content');
    if (!el) return;
    el.innerHTML = '<div class="pg"><div class="att-empty">Loading…</div></div>';
    const fn = TABS[name];
    if (fn) fn(el);
  }

  /* ─────────── UNIQUE IDs ─────────── */
  async function renderIDs(container) {
    container.innerHTML = `<div class="pg">
      <h2>Lecturer Unique IDs</h2>
      <p class="sub">Generate IDs from a pool of 1 trillion+ and send to lecturers. Each ID registers exactly one account.</p>
      <div class="strip strip-amber">
        <strong>How to distribute:</strong> Generate an ID, copy it, send to the lecturer by WhatsApp or email.
        They enter it on the Lecturer Registration page from their own device.
      </div>
      <div class="inner-panel">
        <h3>Generate a new Unique ID</h3>
        <div class="two-col" style="margin-top:10px">
          <div class="field">
            <label class="field-label">Intended for (your reference)</label>
            <input type="text" id="uid-for" class="field-input" placeholder="Dr. Mensah"/>
          </div>
          <div class="field">
            <label class="field-label">Department (optional)</label>
            <select id="uid-dept" class="field-input"><option value="">Select…</option></select>
          </div>
        </div>
        <button class="btn btn-ug btn-sm" onclick="SADM.generateUID()">Generate Unique ID</button>
        <div id="uid-result" style="display:none;margin-top:12px">
          <div class="uid-box">
            <div class="uid-lbl">Unique Lecturer ID — copy and send to the lecturer</div>
            <div class="uid-val" id="uid-display"></div>
          </div>
          <button class="btn btn-secondary btn-sm" style="margin-top:8px" onclick="SADM.copyUID()">📋 Copy ID</button>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h3 id="uid-heading">All issued IDs</h3>
        <select id="uid-filter" class="field-input" style="width:auto;padding:6px 9px;font-size:12px"
                onchange="SADM.loadUIDs()">
          <option value="all">All</option>
          <option value="available">Available</option>
          <option value="assigned">Assigned</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>
      <div id="uid-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    UI.fillDeptSelect('uid-dept');
    await loadUIDs();
  }

  async function loadUIDs() {
    const el     = document.getElementById('uid-list');
    const filter = document.getElementById('uid-filter')?.value || 'all';
    if (!el) return;
    try {
      const all  = await DB.UID.getAll();
      const data = filter === 'all' ? all : all.filter(u => u.status === filter);
      const hdr  = document.getElementById('uid-heading');
      if (hdr) hdr.textContent = `All issued IDs (${data.length.toLocaleString()})`;
      el.innerHTML = data.length
        ? data.map(u => `
          <div class="att-item">
            <div class="att-dot" style="background:${
              u.status==='available' ? 'var(--green-t)' :
              u.status==='revoked'   ? 'var(--danger)'  : 'var(--text4)'}"></div>
            <span style="font-family:monospace;font-weight:600;font-size:13px;color:${
              u.status==='available' ? 'var(--ug)' : 'var(--text3)'}">
              ${UI.esc(u.id)}</span>
            <span class="pill ${
              u.status==='available' ? 'pill-green' :
              u.status==='assigned'  ? 'pill-gray'  : 'pill-red'}">${u.status}</span>
            <span style="font-size:12px;color:var(--text3)">${UI.esc(u.intendedFor || '—')}</span>
            <span class="att-time">${new Date(u.createdAt).toLocaleDateString()}</span>
            ${u.status === 'available'
              ? `<button class="btn btn-danger btn-sm" onclick="SADM.revokeUID('${u.id}')">Revoke</button>`
              : ''}
          </div>`).join('')
        : '<div class="no-rec">No IDs match this filter.</div>';
    } catch (err) {
      el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  async function generateUID() {
    const forName = document.getElementById('uid-for')?.value.trim();
    const dept    = document.getElementById('uid-dept')?.value;
    try {
      const all     = await DB.UID.getAll();
      const existing = new Set(all.map(u => u.id));
      let uid; let tries = 0;
      do { uid = UI.makeLecUID(); tries++; } while (existing.has(uid) && tries < 50);
      const entry = {
        id: uid, status: 'available',
        intendedFor: forName || '(unspecified)',
        department: dept || '',
        createdBy: AUTH.getSession()?.id || '',
        createdAt: Date.now(),
      };
      await DB.UID.set(uid, entry);
      document.getElementById('uid-display').textContent = uid;
      document.getElementById('uid-result').style.display = 'block';
      document.getElementById('uid-for').value = '';
      loadUIDs();
    } catch (err) { MODAL.error('Error', err.message); }
  }

  function copyUID() {
    const v = document.getElementById('uid-display')?.textContent;
    if (!v) return;
    navigator.clipboard?.writeText(v)
      .then(() => MODAL.success('Copied!', `ID: ${v}`))
      .catch(() => MODAL.prompt('Copy this ID manually', '', { defaultValue: v, placeholder: v }));
  }

  async function revokeUID(id) {
    const ok = await MODAL.confirm('Revoke this ID?',
      'The lecturer will not be able to register with this ID any more.',
      { icon: '🚫', confirmLabel: 'Revoke', confirmCls: 'btn-danger' });
    if (!ok) return;
    try { await DB.UID.update(id, { status: 'revoked' }); loadUIDs(); }
    catch (err) { MODAL.error('Error', err.message); }
  }

  /* ─────────── LECTURERS ─────────── */
  async function renderLecturers(container) {
    container.innerHTML = `<div class="pg">
      <h2>All lecturers</h2>
      <p class="sub">All registered UG lecturers across all departments.</p>
      <div id="all-lec-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const lecs = await DB.LEC.getAll();
      const el   = document.getElementById('all-lec-list');
      el.innerHTML = lecs.length
        ? lecs.map(l => `
          <div class="att-item">
            <div class="att-dot" style="background:var(--amber)"></div>
            <span class="att-name">${UI.esc(l.name)}</span>
            <span style="font-family:monospace;font-size:12px;color:var(--ug);font-weight:600">
              ${UI.esc(l.lecId)}</span>
            <span class="att-sid">${UI.esc(l.email)}</span>
            <span class="pill pill-gray">${UI.esc(l.department || '—')}</span>
            <span class="att-time">${new Date(l.createdAt).toLocaleDateString()}</span>
            <button class="btn btn-danger btn-sm" onclick="SADM.removeLec('${l.id}','${UI.esc(l.name)}')">
              Remove</button>
          </div>`).join('')
        : '<div class="no-rec">No lecturers registered yet.</div>';
    } catch (err) {
      document.getElementById('all-lec-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  async function removeLec(uid, name) {
    const ok = await MODAL.confirm(
      `Remove ${name}?`,
      'Their session records are preserved in the admin backup.',
      { confirmCls: 'btn-danger', confirmLabel: 'Remove lecturer' });
    if (!ok) return;
    try {
      // Free the unique ID
      const lec = await DB.LEC.get(uid);
      if (lec?.lecId) await DB.UID.update(lec.lecId, { status:'available', assignedTo:null, assignedAt:null });
      await DB.LEC.delete(uid);
      renderLecturers(document.getElementById('sadm-content'));
    } catch (err) { MODAL.error('Error', err.message); }
  }

  /* ─────────── ALL SESSIONS ─────────── */
  async function renderSessions(container) {
    container.innerHTML = `<div class="pg">
      <h2>All sessions</h2>
      <p class="sub">Every session across all departments and lecturers.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <select id="s-dept-f" class="field-input" style="width:auto;font-size:12px;padding:7px 10px"
                onchange="SADM.filterSessions()">
          <option value="all">All departments</option>
        </select>
        <select id="s-lec-f" class="field-input" style="width:auto;font-size:12px;padding:7px 10px"
                onchange="SADM.filterSessions()">
          <option value="all">All lecturers</option>
        </select>
        <button class="btn btn-secondary btn-sm" onclick="SADM.exportAllCSV()">⬇ Export CSV</button>
      </div>
      <div id="all-sess-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all = await DB.SESSION.getAll();
      // Populate filter dropdowns
      const depts = [...new Set(all.map(s=>s.department).filter(Boolean))].sort();
      const lecs  = [...new Set(all.map(s=>s.lecturer).filter(Boolean))].sort();
      const d1 = document.getElementById('s-dept-f');
      const d2 = document.getElementById('s-lec-f');
      depts.forEach(d => { const o=document.createElement('option'); o.value=o.textContent=d; d1.appendChild(o); });
      lecs.forEach(l  => { const o=document.createElement('option'); o.value=o.textContent=l; d2.appendChild(o); });
      filterSessions();
    } catch (err) {
      document.getElementById('all-sess-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  async function filterSessions() {
    const el   = document.getElementById('all-sess-list'); if (!el) return;
    const dF   = document.getElementById('s-dept-f')?.value || 'all';
    const lF   = document.getElementById('s-lec-f')?.value  || 'all';
    try {
      const all      = await DB.SESSION.getAll();
      const filtered = all
        .filter(s => (dF==='all'||s.department===dF) && (lF==='all'||s.lecturer===lF))
        .sort((a,b) => b.createdAt-a.createdAt);
      el.innerHTML = filtered.length
        ? filtered.slice(0, 60).map(s => {
            const recs = Object.keys(s.records || {}).length;
            return `<div class="sess-card"><div class="sc-hdr"><div>
              <div class="sc-title">${UI.esc(s.courseCode)} — ${UI.esc(s.courseName)}
                <span class="pill ${s.active?'pill-teal':'pill-gray'}">${s.active?'active':'ended'}</span>
              </div>
              <div class="sc-meta">${UI.esc(s.lecturer)} · ${UI.esc(s.lecId)} · ${UI.esc(s.department||'—')} · ${UI.esc(s.date)} · ${recs} present</div>
            </div></div></div>`;
          }).join('') +
          (filtered.length > 60 ? '<div style="font-size:12px;color:var(--text4);text-align:center;padding:10px">Showing first 60. Use CSV export for all.</div>' : '')
        : '<div class="no-rec">No sessions match.</div>';
    } catch (err) { el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`; }
  }

  async function exportAllCSV() {
    MODAL.loading('Preparing CSV…');
    try {
      const all  = await DB.SESSION.getAll();
      const dF   = document.getElementById('s-dept-f')?.value || 'all';
      const lF   = document.getElementById('s-lec-f')?.value  || 'all';
      const data = all.filter(s => (dF==='all'||s.department===dF) && (lF==='all'||s.lecturer===lF));
      const rows = [['Date','Course Code','Course','Student Name','Student ID','Fingerprint','Location','Time','Lecturer','Lecturer ID','Department']];
      data.forEach(s => Object.values(s.records||{}).forEach(r =>
        rows.push([s.date,s.courseCode,s.courseName,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.lecturer,s.lecId,s.department||''])));
      UI.dlCSV(rows, `UG_ALL_SESSIONS_${UI.todayStr()}`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  /* ─────────── OVERALL DATABASE ─────────── */
  async function renderDatabase(container) {
    container.innerHTML = `<div class="pg">
      <h2>Overall attendance database</h2>
      <p class="sub">All attendance records across all departments and courses. Download as Master Excel.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="btn btn-ug btn-sm"        onclick="SADM.masterExcel()">⬇ Master Excel</button>
        <button class="btn btn-secondary btn-sm" onclick="SADM.masterCSV()">⬇ Master CSV</button>
      </div>
      <div id="sadm-db-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all    = await DB.SESSION.getAll();
      const groups = {};
      all.forEach(s => {
        const k = s.courseCode;
        if (!groups[k]) groups[k] = { code:s.courseCode, name:s.courseName, depts:new Set(), count:0, total:0 };
        groups[k].count++;
        groups[k].total += Object.keys(s.records||{}).length;
        if (s.department) groups[k].depts.add(s.department);
      });
      const el = document.getElementById('sadm-db-list');
      el.innerHTML = Object.values(groups).length
        ? Object.values(groups).sort((a,b)=>a.code.localeCompare(b.code)).map(g =>
            `<div class="sess-card"><div class="sc-hdr"><div>
              <div class="sc-title">${UI.esc(g.code)} — ${UI.esc(g.name)}</div>
              <div class="sc-meta">${g.count} sessions · ${g.total} total check-ins · Depts: ${[...g.depts].join(', ')}</div>
            </div></div></div>`).join('')
        : '<div class="no-rec">No data yet.</div>';
    } catch (err) {
      document.getElementById('sadm-db-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  async function masterExcel() {
    MODAL.loading('Preparing master Excel…');
    try {
      const all     = await DB.SESSION.getAll();
      const wb      = XLSX.utils.book_new();
      const courses = {};
      all.forEach(s => {
        const c = s.courseCode;
        if (!courses[c]) courses[c] = { rows:[['Date','Session ID','Student Name','Student ID','Fingerprint','Location','Time','Lecturer','Lecturer ID','Department']] };
        Object.values(s.records||{}).forEach(r =>
          courses[c].rows.push([s.date,s.id,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.lecturer,s.lecId,s.department||'']));
        if (!Object.keys(s.records||{}).length)
          courses[c].rows.push([s.date,s.id,'(no check-ins)','','','','',s.lecturer,s.lecId,s.department||'']);
      });
      Object.entries(courses).forEach(([code, { rows }]) => {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = rows[0].map(() => ({ wch: 20 }));
        XLSX.utils.book_append_sheet(wb, ws, code.slice(0, 31));
      });
      XLSX.writeFile(wb, `UG_MASTER_ALL_${UI.todayStr()}.xlsx`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  async function masterCSV() {
    MODAL.loading('Preparing master CSV…');
    try {
      const all  = await DB.SESSION.getAll();
      const rows = [['Date','Course Code','Course','Student Name','Student ID','Fingerprint','Location','Time','Lecturer','Lecturer ID','Department']];
      all.forEach(s => Object.values(s.records||{}).forEach(r =>
        rows.push([s.date,s.courseCode,s.courseName,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.lecturer,s.lecId,s.department||''])));
      UI.dlCSV(rows, `UG_MASTER_ALL_${UI.todayStr()}`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  /* ─────────── CO-ADMIN MANAGEMENT ─────────── */
  async function renderCoAdmins(container) {
    container.innerHTML = `<div class="pg">
      <h2>Co-admin management</h2>
      <p class="sub">Approve applications and manage co-admin access. Co-admins can only see their own department's data.</p>
      <div id="pending-section" style="display:none">
        <div class="strip strip-amber"><strong>⏳ Pending applications — review below:</strong></div>
        <div id="pending-list"></div>
        <hr class="divider"/>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h3>Active co-admins</h3>
      </div>
      <div id="ca-active-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all     = await DB.CA.getAll();
      const pending = all.filter(c => c.status === 'pending');
      const active  = all.filter(c => c.status === 'active');
      const dot     = document.getElementById('cadm-dot');
      if (dot) dot.style.display = pending.length ? 'inline-block' : 'none';
      const ps = document.getElementById('pending-section');
      const pl = document.getElementById('pending-list');
      if (ps) ps.style.display = pending.length ? 'block' : 'none';
      if (pl) pl.innerHTML = pending.map(c => `
        <div class="appr-item">
          <div class="appr-hdr">
            <div><strong>${UI.esc(c.name)}</strong> — ${UI.esc(c.department)}<br/>
              <span style="font-size:12px;color:var(--text3)">${UI.esc(c.email)}</span></div>
            <span style="font-size:11px;color:var(--text4)">${new Date(c.createdAt).toLocaleString()}</span>
          </div>
          <div class="appr-act">
            <button class="btn btn-teal btn-sm" onclick="SADM.approveCA('${c.id}')">✓ Approve</button>
            <button class="btn btn-danger btn-sm" onclick="SADM.rejectCA('${c.id}','${UI.esc(c.name)}')">✗ Reject</button>
          </div>
        </div>`).join('');
      const al = document.getElementById('ca-active-list');
      al.innerHTML = active.length
        ? active.map(c => `
          <div class="att-item">
            <div class="att-dot" style="background:var(--amber)"></div>
            <span class="att-name">${UI.esc(c.name)}</span>
            <span class="att-sid">${UI.esc(c.email)}</span>
            <span class="pill pill-amber">${UI.esc(c.department || '—')}</span>
            <span class="att-time">${new Date(c.createdAt).toLocaleDateString()}</span>
            <button class="btn btn-danger btn-sm" onclick="SADM.revokeCA('${c.id}','${UI.esc(c.name)}')">Revoke</button>
            <button class="btn btn-danger btn-sm" onclick="SADM.deleteCA('${c.id}','${UI.esc(c.name)}')">Delete</button>
          </div>`).join('')
        : '<div class="no-rec">No active co-admins yet.</div>';
    } catch (err) { console.error(err); }
  }

  async function approveCA(id) {
    try {
      await DB.CA.update(id, { status: 'active', approvedAt: Date.now() });
      await MODAL.success('Co-admin approved', 'They can now sign in.');
      renderCoAdmins(document.getElementById('sadm-content'));
    } catch (err) { MODAL.error('Error', err.message); }
  }
  async function rejectCA(id, name) {
    const ok = await MODAL.confirm(`Reject ${name}?`, 'The application will be permanently deleted.', { confirmCls:'btn-danger' });
    if (!ok) return;
    try { await DB.CA.delete(id); renderCoAdmins(document.getElementById('sadm-content')); }
    catch (err) { MODAL.error('Error', err.message); }
  }
  async function revokeCA(id, name) {
    const ok = await MODAL.confirm(`Revoke ${name}?`, 'They will no longer be able to sign in.', { confirmCls:'btn-danger' });
    if (!ok) return;
    try { await DB.CA.update(id, { status: 'revoked' }); renderCoAdmins(document.getElementById('sadm-content')); }
    catch (err) { MODAL.error('Error', err.message); }
  }
  async function deleteCA(id, name) {
    const ok = await MODAL.confirm(`Delete ${name}?`, 'Permanently removes their account.', { confirmCls:'btn-danger' });
    if (!ok) return;
    try { await DB.CA.delete(id); renderCoAdmins(document.getElementById('sadm-content')); }
    catch (err) { MODAL.error('Error', err.message); }
  }

  /* ─────────── SETTINGS ─────────── */
  function renderSettings(container) {
    const user = AUTH.getSession();
    container.innerHTML = `<div class="pg">
      <h2>Settings</h2>
      <div class="inner-panel">
        <h3>Appearance</h3>
        <div style="display:flex;gap:10px;margin-top:10px">
          <button class="btn btn-secondary btn-sm" onclick="THEME.set('light')">☀️ Light mode</button>
          <button class="btn btn-secondary btn-sm" onclick="THEME.set('dark')">🌙 Dark mode</button>
        </div>
      </div>
      <div class="inner-panel">
        <h3>Signed in as</h3>
        <p style="font-size:14px;margin-top:8px;color:var(--text2)">${UI.esc(user?.name || '—')}</p>
        <p style="font-size:13px;color:var(--text3)">${UI.esc(user?.email || '—')}</p>
      </div>
      <div style="background:var(--surface);border:1px solid var(--danger-b);border-radius:12px;padding:16px">
        <h3 class="text-danger">Danger zone</h3>
        <p style="font-size:13px;color:var(--text3);margin:8px 0 12px">
          Permanently deletes all lecturer accounts, sessions, UIDs and co-admins.
          The administrator account is kept.
        </p>
        <button class="btn btn-danger btn-sm" onclick="SADM.resetAll()">Reset all data</button>
      </div>
    </div>`;
  }

  async function resetAll() {
    const val = await MODAL.prompt(
      'Confirm data reset',
      'Type <strong>RESET</strong> to confirm. This permanently deletes all lecturer accounts, sessions, UIDs and co-admins.',
      { icon:'⚠️', placeholder:'Type RESET', confirmLabel:'Delete everything', confirmCls:'btn-danger' }
    );
    if (val !== 'RESET') { if (val !== null) MODAL.alert('Cancelled','You must type RESET exactly.'); return; }
    MODAL.loading('Resetting…');
    try {
      await Promise.all([
        CONFIG._db?.ref('lecs').remove(),
        CONFIG._db?.ref('sessions').remove(),
        CONFIG._db?.ref('uids').remove(),
        CONFIG._db?.ref('cas').remove(),
        CONFIG._db?.ref('tas').remove(),
        CONFIG._db?.ref('taInvites').remove(),
        CONFIG._db?.ref('backup').remove(),
      ]);
      MODAL.close();
      await MODAL.success('Reset complete','All data has been deleted.');
      renderSettings(document.getElementById('sadm-content'));
    } catch (err) { MODAL.close(); MODAL.error('Reset failed', err.message); }
  }

  return {
    tab, loadUIDs, generateUID, copyUID, revokeUID,
    removeLec,
    filterSessions, exportAllCSV,
    masterExcel, masterCSV,
    approveCA, rejectCA, revokeCA, deleteCA,
    resetAll,
  };
})();


/* ══════════════════════════════════════════════
   CO-ADMIN
══════════════════════════════════════════════ */
const CADM = (() => {
  const TABS = {
    ids:      renderIDs,
    lecturers:renderLecturers,
    sessions: renderSessions,
    database: renderDatabase,
  };

  function tab(name) {
    document.querySelectorAll('#view-cadmin .tab').forEach(t =>
      t.classList.toggle('active', t.textContent.trim().toLowerCase().startsWith(name)));
    const el = document.getElementById('cadm-content');
    if (!el) return;
    el.innerHTML = '<div class="pg"><div class="att-empty">Loading…</div></div>';
    const fn = TABS[name];
    if (fn) fn(el);
  }

  function _myDept() { return AUTH.getSession()?.department || ''; }

  /* ─────────── ASSIGN IDs ─────────── */
  async function renderIDs(container) {
    const dept = _myDept();
    container.innerHTML = `<div class="pg">
      <h2>Assign Lecturer IDs</h2>
      <p class="sub">Generate Unique IDs for lecturers in <strong>${UI.esc(dept)}</strong>.</p>
      <div class="inner-panel">
        <h3>Generate ID for a lecturer</h3>
        <div class="field" style="margin-top:10px">
          <label class="field-label">Intended for (lecturer name)</label>
          <input type="text" id="cadm-uid-for" class="field-input" placeholder="Lecturer name"/>
        </div>
        <button class="btn btn-ug btn-sm" onclick="CADM.generateUID()">Generate ID</button>
        <div id="cadm-uid-result" style="display:none;margin-top:12px">
          <div class="uid-box">
            <div class="uid-lbl">Unique Lecturer ID — copy and send to the lecturer</div>
            <div class="uid-val" id="cadm-uid-display"></div>
          </div>
          <button class="btn btn-secondary btn-sm" style="margin-top:8px" onclick="CADM.copyUID()">📋 Copy</button>
        </div>
      </div>
      <h3>IDs you have issued</h3>
      <div id="cadm-uid-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    await loadMyUIDs();
  }

  async function loadMyUIDs() {
    const el   = document.getElementById('cadm-uid-list'); if (!el) return;
    const myId = AUTH.getSession()?.id || '';
    try {
      const all  = await DB.UID.getAll();
      const mine = all.filter(u => u.createdBy === myId);
      el.innerHTML = mine.length
        ? mine.map(u => `
          <div class="att-item">
            <div class="att-dot" style="background:${u.status==='available'?'var(--green-t)':'var(--text4)'}"></div>
            <span style="font-family:monospace;font-weight:600;font-size:13px;color:var(--ug)">
              ${UI.esc(u.id)}</span>
            <span class="pill ${u.status==='available'?'pill-green':'pill-gray'}">${u.status}</span>
            <span style="font-size:12px;color:var(--text3)">${UI.esc(u.intendedFor || '—')}</span>
            <span class="att-time">${new Date(u.createdAt).toLocaleDateString()}</span>
            ${u.status==='available'
              ? `<button class="btn btn-danger btn-sm" onclick="CADM.revokeUID('${u.id}')">Revoke</button>`
              : ''}
          </div>`).join('')
        : '<div class="no-rec">No IDs issued yet.</div>';
    } catch (err) { el.innerHTML = `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`; }
  }

  async function generateUID() {
    const forName = document.getElementById('cadm-uid-for')?.value.trim();
    const user    = AUTH.getSession();
    try {
      const all      = await DB.UID.getAll();
      const existing = new Set(all.map(u => u.id));
      let uid; let tries = 0;
      do { uid = UI.makeLecUID(); tries++; } while (existing.has(uid) && tries < 50);
      await DB.UID.set(uid, {
        id: uid, status: 'available',
        intendedFor: forName || '(unspecified)',
        department: user?.department || '',
        createdBy: user?.id || '',
        createdAt: Date.now(),
      });
      document.getElementById('cadm-uid-display').textContent = uid;
      document.getElementById('cadm-uid-result').style.display = 'block';
      document.getElementById('cadm-uid-for').value = '';
      loadMyUIDs();
    } catch (err) { MODAL.error('Error', err.message); }
  }

  function copyUID() {
    const v = document.getElementById('cadm-uid-display')?.textContent;
    if (!v) return;
    navigator.clipboard?.writeText(v)
      .then(() => MODAL.success('Copied!', `ID: ${v}`))
      .catch(() => MODAL.prompt('Copy this ID manually', '', { defaultValue: v }));
  }

  async function revokeUID(id) {
    const ok = await MODAL.confirm('Revoke this ID?','The lecturer will not be able to use it.',{ confirmCls:'btn-danger' });
    if (!ok) return;
    try { await DB.UID.update(id, { status: 'revoked' }); loadMyUIDs(); }
    catch (err) { MODAL.error('Error', err.message); }
  }

  /* ─────────── LECTURERS (dept only) ─────────── */
  async function renderLecturers(container) {
    const dept = _myDept();
    container.innerHTML = `<div class="pg">
      <h2>Lecturers in ${UI.esc(dept)}</h2>
      <p class="sub">Only lecturers in your department are shown.</p>
      <div id="cadm-lec-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all  = await DB.LEC.getAll();
      const mine = all.filter(l => l.department === dept);
      document.getElementById('cadm-lec-list').innerHTML = mine.length
        ? mine.map(l => `
          <div class="att-item">
            <div class="att-dot" style="background:var(--amber)"></div>
            <span class="att-name">${UI.esc(l.name)}</span>
            <span style="font-family:monospace;font-size:12px;color:var(--ug);font-weight:600">
              ${UI.esc(l.lecId)}</span>
            <span class="att-sid">${UI.esc(l.email)}</span>
            <span class="att-time">${new Date(l.createdAt).toLocaleDateString()}</span>
          </div>`).join('')
        : '<div class="no-rec">No lecturers in your department yet.</div>';
    } catch (err) {
      document.getElementById('cadm-lec-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  /* ─────────── SESSIONS (dept only) ─────────── */
  async function renderSessions(container) {
    const dept = _myDept();
    container.innerHTML = `<div class="pg">
      <h2>Sessions in ${UI.esc(dept)}</h2>
      <p class="sub">Sessions from lecturers in your department only.</p>
      <div id="cadm-sess-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all  = await DB.SESSION.getAll();
      const mine = all.filter(s => s.department === dept).sort((a,b) => b.createdAt-a.createdAt);
      document.getElementById('cadm-sess-list').innerHTML = mine.length
        ? mine.map(s => {
            const recs = Object.keys(s.records||{}).length;
            return `<div class="sess-card"><div class="sc-hdr"><div>
              <div class="sc-title">${UI.esc(s.courseCode)} — ${UI.esc(s.courseName)}
                <span class="pill ${s.active?'pill-teal':'pill-gray'}">${s.active?'active':'ended'}</span>
              </div>
              <div class="sc-meta">${UI.esc(s.lecturer)} · ${UI.esc(s.date)} · ${recs} present</div>
            </div></div></div>`;
          }).join('')
        : '<div class="no-rec">No sessions in your department yet.</div>';
    } catch (err) {
      document.getElementById('cadm-sess-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  /* ─────────── DATABASE (dept only) ─────────── */
  async function renderDatabase(container) {
    const dept = _myDept();
    container.innerHTML = `<div class="pg">
      <h2>Department attendance database</h2>
      <p class="sub">All attendance records for <strong>${UI.esc(dept)}</strong>.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="btn btn-ug btn-sm"        onclick="CADM.deptExcel()">⬇ Department Excel</button>
        <button class="btn btn-secondary btn-sm" onclick="CADM.deptCSV()">⬇ Department CSV</button>
      </div>
      <div id="cadm-db-list"><div class="att-empty">Loading…</div></div>
    </div>`;
    try {
      const all    = await DB.SESSION.getAll();
      const mine   = all.filter(s => s.department === dept);
      const groups = {};
      mine.forEach(s => {
        const k = s.courseCode;
        if (!groups[k]) groups[k] = { code:s.courseCode, name:s.courseName, count:0, total:0 };
        groups[k].count++;
        groups[k].total += Object.keys(s.records||{}).length;
      });
      document.getElementById('cadm-db-list').innerHTML = Object.values(groups).length
        ? Object.values(groups).sort((a,b)=>a.code.localeCompare(b.code)).map(g =>
            `<div class="sess-card"><div class="sc-hdr"><div>
              <div class="sc-title">${UI.esc(g.code)} — ${UI.esc(g.name)}</div>
              <div class="sc-meta">${g.count} sessions · ${g.total} total check-ins</div>
            </div></div></div>`).join('')
        : '<div class="no-rec">No data yet.</div>';
    } catch (err) {
      document.getElementById('cadm-db-list').innerHTML =
        `<div class="no-rec">Error: ${UI.esc(err.message)}</div>`;
    }
  }

  async function deptExcel() {
    MODAL.loading('Preparing department Excel…');
    const dept = _myDept();
    try {
      const all  = await DB.SESSION.getAll();
      const mine = all.filter(s => s.department === dept);
      const wb   = XLSX.utils.book_new();
      const courses = {};
      mine.forEach(s => {
        if (!courses[s.courseCode])
          courses[s.courseCode] = { rows:[['Date','Session ID','Student Name','Student ID','Fingerprint','Location','Time','Lecturer','Lecturer ID']] };
        Object.values(s.records||{}).forEach(r =>
          courses[s.courseCode].rows.push([s.date,s.id,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.lecturer,s.lecId]));
      });
      Object.entries(courses).forEach(([code, { rows }]) => {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = rows[0].map(() => ({ wch: 20 }));
        XLSX.utils.book_append_sheet(wb, ws, code.slice(0, 31));
      });
      XLSX.writeFile(wb, `UG_DEPT_${dept.replace(/\W/g,'_')}_${UI.todayStr()}.xlsx`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  async function deptCSV() {
    const dept = _myDept();
    MODAL.loading('Preparing CSV…');
    try {
      const all  = await DB.SESSION.getAll();
      const mine = all.filter(s => s.department === dept);
      const rows = [['Date','Course Code','Course','Student Name','Student ID','Fingerprint','Location','Time','Lecturer','Lecturer ID']];
      mine.forEach(s => Object.values(s.records||{}).forEach(r =>
        rows.push([s.date,s.courseCode,s.courseName,r.name,r.studentId,(r.fingerprint||'').slice(0,16),r.locNote||'',r.time,s.lecturer,s.lecId])));
      UI.dlCSV(rows, `UG_DEPT_${dept.replace(/\W/g,'_')}_${UI.todayStr()}`);
      MODAL.close();
    } catch (err) { MODAL.close(); MODAL.error('Export failed', err.message); }
  }

  return { tab, generateUID, copyUID, revokeUID, deptExcel, deptCSV };
})();
