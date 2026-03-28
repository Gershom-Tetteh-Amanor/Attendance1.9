/* ═══════════════════════════════════════════════
   DB — Firebase Realtime Database abstraction
   All database reads/writes centralised here.
   No other module touches the DB directly.
   Single Responsibility Principle.
═══════════════════════════════════════════════ */
'use strict';

const DB = (() => {
  const fb = () => CONFIG._db;

  /* ── Helpers ── */
  const ref  = path => fb()?.ref(path);
  const once = path => ref(path)?.once('value');
  const set  = (path, val) => ref(path)?.set(val);
  const upd  = (path, val) => ref(path)?.update(val);
  const push = (path, val) => ref(path)?.push(val);
  const rem  = path => ref(path)?.remove();

  async function get(path) {
    if (!fb()) return null;
    const snap = await once(path);
    return snap?.val() ?? null;
  }
  async function getMap(path) {
    const val = await get(path);
    return val ? Object.entries(val) : [];
  }
  async function getArr(path) {
    const val = await get(path);
    return val ? Object.values(val) : [];
  }

  /* ── Listen to a node in real time ── */
  function listen(path, cb) {
    if (!fb()) return () => {};
    const r  = ref(path);
    const fn = snap => cb(snap.val());
    r.on('value', fn);
    return () => r.off('value', fn);
  }

  /* ═══════════════ SUPER ADMIN ══════════════ */
  const SA = {
    async get()       { return get('sa'); },
    async exists()    { return !!(await get('sa/email')); },
    async set(data)   { return set('sa', data); },
    async update(d)   { return upd('sa', d); },
  };

  /* ═══════════════ CO-ADMINS ════════════════ */
  const CA = {
    async getAll()    { return getArr('cas'); },
    async getByEmail(email) {
      if (!fb()) return null;
      const snap = await fb().ref('cas').orderByChild('email').equalTo(email).once('value');
      const val  = snap.val();
      return val ? Object.entries(val)[0] : null; // [uid, data]
    },
    async set(uid, data) { return set(`cas/${uid}`, data); },
    async update(uid, d) { return upd(`cas/${uid}`, d); },
    async delete(uid)    { return rem(`cas/${uid}`); },
  };

  /* ═══════════════ LECTURERS ════════════════ */
  const LEC = {
    async getAll()    { return getArr('lecs'); },
    async get(uid)    { return get(`lecs/${uid}`); },
    async getByEmail(email) {
      if (!fb()) return null;
      const snap = await fb().ref('lecs').orderByChild('email').equalTo(email).once('value');
      const val  = snap.val();
      if (!val) return null;
      const [uid, data] = Object.entries(val)[0];
      return { uid, ...data };
    },
    async set(uid, data) { return set(`lecs/${uid}`, data); },
    async delete(uid) { return rem(`lecs/${uid}`); },
  };

  /* ═══════════════ TEACHING ASSISTANTS ══════ */
  const TA = {
    async getAll()    { return getArr('tas'); },
    async get(uid)    { return get(`tas/${uid}`); },
    async getByEmail(email) {
      if (!fb()) return null;
      const snap = await fb().ref('tas').orderByChild('email').equalTo(email).once('value');
      const val  = snap.val();
      if (!val) return null;
      const [uid, data] = Object.entries(val)[0];
      return { uid, ...data };
    },
    async set(uid, data) { return set(`tas/${uid}`, data); },
    async update(uid, d) { return upd(`tas/${uid}`, d); },
    getInviteByCode: async code => {
      if (!fb()) return null;
      const snap = await fb().ref('taInvites').orderByChild('code').equalTo(code).once('value');
      const val  = snap.val();
      return val ? Object.entries(val)[0] : null; // [key, data]
    },
    async setInvite(key, data) { return set(`taInvites/${key}`, data); },
    async updateInvite(key, d) { return upd(`taInvites/${key}`, d); },
  };

  /* ═══════════════ UNIQUE IDs ═══════════════ */
  const UID = {
    async getAll()    { return getArr('uids'); },
    async get(id)     { return get(`uids/${_k(id)}`); },
    async set(id, data){ return set(`uids/${_k(id)}`, data); },
    async update(id, d){ return upd(`uids/${_k(id)}`, d); },
  };

  /* ═══════════════ SESSIONS ═════════════════ */
  const SESSION = {
    async get(id)     { return get(`sessions/${id}`); },
    async set(id, data){ return set(`sessions/${id}`, data); },
    async update(id, d){ return upd(`sessions/${id}`, d); },
    async delete(id)  { return rem(`sessions/${id}`); },
    async byLec(lecUid) {
      if (!fb()) return [];
      const snap = await fb().ref('sessions').orderByChild('lecFbId').equalTo(lecUid).once('value');
      return snap.val() ? Object.values(snap.val()) : [];
    },
    async getAll()    { return getArr('sessions'); },
    listenRecords: (id, cb) => listen(`sessions/${id}/records`, val => cb(val ? Object.values(val) : [])),
    listenBlocked: (id, cb) => listen(`sessions/${id}/blocked`, val => cb(val ? Object.values(val) : [])),
    async pushRecord (id, r) { return push(`sessions/${id}/records`, r); },
    async pushBlocked(id, b) { return push(`sessions/${id}/blocked`, b); },
    async addDevice  (id, fp){ return set(`sessions/${id}/devs/${_k(fp)}`, true); },
    async hasDevice  (id, fp){ return !!(await get(`sessions/${id}/devs/${_k(fp)}`)); },
    async addSid     (id, s) { return set(`sessions/${id}/sids/${_k(btoa(s.toUpperCase()))}`, s.toUpperCase()); },
    async hasSid     (id, s) { return !!(await get(`sessions/${id}/sids/${_k(btoa(s.toUpperCase()))}`)); },
  };

  /* ═══════════════ BACKUP ═══════════════════ */
  const BACKUP = {
    async save(lecId, sessId, data) { return set(`backup/${lecId}/${sessId}`, data); },
    async getAll()                  { return get('backup') || {}; },
  };

  /* Firebase key sanitiser: removes chars Firebase forbids: . # $ [ ] / */
  const _k = s => String(s).replace(/[.#$[\]/]/g, '_');

  return { SA, CA, LEC, TA, UID, SESSION, BACKUP, listen };
})();
