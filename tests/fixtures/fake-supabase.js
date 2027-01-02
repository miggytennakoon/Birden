// In-memory stand-in for vendor/supabase.js. window.__db holds the rows; window.__net logs calls.
// window.__keepDb = true: the rows survive a reload, like a real account.
window.__db = (window.__keepDb && JSON.parse(localStorage.getItem('fake_db') || 'null')) || window.__seedDb || { profiles: [], sightings: [], sighting_private: [], suggestions: [], favourites: [] };
window.__net = []; window.__fail = {}; window.__delay = 15;
window.supabase = { createClient() {
  let session = JSON.parse(localStorage.getItem('fake_session') || 'null'); const subs = [];
  const set = (s, ev) => { session = s; s ? localStorage.setItem('fake_session', JSON.stringify(s)) : localStorage.removeItem('fake_session'); return Promise.all(subs.map(f => f(ev, s))); };
  const from = (table) => {
    const q = { op: 'select', f: [], lt: [], r: null };
    const keep = r => { if (window.__keepDb) localStorage.setItem('fake_db', JSON.stringify(window.__db)); return r; };
    const run = async () => keep(await run1());
    const run1 = async () => {
      await new Promise(r => setTimeout(r, window.__delay));
      window.__net.push({ table, op: q.op, n: Array.isArray(q.rows) ? q.rows.length : undefined });
      if (window.__fail[table + ':' + q.op]) return { data: null, error: { message: 'fake failure' } };
      const T = window.__db[table]; if (!T) return { data: null, error: { message: 'relation does not exist' } };
      const hit = T.filter(x => q.f.every(([k, v]) => Array.isArray(v) ? v.includes(x[k]) : x[k] === v) && q.lt.every(([k, v]) => x[k] < v));
      if (q.op === 'delete') { hit.forEach(x => T.splice(T.indexOf(x), 1)); return { data: null, error: null }; }
      if (q.op === 'insert') { [].concat(q.rows).forEach(x => T.push({ id: (window.__nid = (window.__nid || 1000) + 1), ...x })); return { data: null, error: null }; }
      if (q.op === 'upsert') { const ks = (q.o?.onConflict || 'id').split(','); [].concat(q.rows).forEach(x => { const e = T.find(y => ks.every(k => y[k] === x[k])); e ? (q.o?.ignoreDuplicates || Object.assign(e, x)) : T.push({ ...x }); }); return { data: q.one ? [].concat(q.rows)[0] : null, error: null }; }
      if (q.op === 'update') { hit.forEach(x => Object.assign(x, q.rows)); return { data: null, error: null }; }
      let d = JSON.parse(JSON.stringify(hit)); d = q.r ? d.slice(q.r[0], q.r[1] + 1) : d; d = d.slice(0, 1000);
      return { data: q.one ? d[0] || null : d, error: null, count: hit.length };
    };
    const b = { then: (a, c) => run().then(a, c) };
    for (const m of ['order', 'limit', 'not', 'gte', 'neq']) b[m] = () => b;
    b.select = () => b; b.eq = (k, v) => { q.f.push([k, v]); return b; }; b.in = (k, v) => { q.f.push([k, v]); return b; }; b.lt = (k, v) => { q.lt.push([k, v]); return b; }; b.range = (a, c) => { q.r = [a, c]; return b; };
    b.single = b.maybeSingle = () => { q.one = true; return b; };
    for (const op of ['insert', 'upsert', 'update', 'delete']) b[op] = (rows, o) => { q.op = op; q.rows = rows; q.o = o; return b; };
    return b;
  };
  const login = async (email, data) => { const user = { id: 'u-' + email.split('@')[0], email, user_metadata: data || {} }; await set({ user }, 'SIGNED_IN'); return { data: { user, session }, error: null }; };
  // Edge functions go over the network, so a test can route **/functions/v1/* and see the real request.
  const functions = { invoke: async (name, { body, headers } = {}) => {
    const r = await fetch('https://fake.supabase.co/functions/v1/' + name, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session ? 'token-' + session.user.id : 'sb_publishable_fake'), ...headers }, body: JSON.stringify(body) }).catch(() => null);
    return !r ? { data: null, error: { name: 'FunctionsFetchError' } } : r.ok ? { data: await r.json(), error: null } : { data: null, error: { name: 'FunctionsHttpError', context: r } }; } };
  return { from, functions, rpc: async (name, args) => { window.__net.push({ rpc: name, args }); if (window.__rpc?.[name]) return window.__rpc[name]; if (name === 'username_available') return { data: /^[a-z0-9_]{3,20}$/.test(args?.name || '') && !window.__db.profiles.some(p => p.username === args.name), error: null }; return { data: null, error: null }; }, channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: f => { subs.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
      signUp: ({ email, options }) => { window.__net.push({ auth: 'signUp', email }); return login(email, options?.data); }, signInWithPassword: async ({ email, password }) => { window.__net.push({ auth: 'signIn', email }); if (window.__accounts && window.__accounts[email] !== password) return { data: { user: null, session: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }; return login(email); }, updateUser: async (o) => { await new Promise(r => setTimeout(r, window.__delay)); window.__net.push({ auth: 'updateUser', keys: Object.keys(o).join(), len: o.password?.length }); return window.__authFail ? { data: null, error: { code: window.__authFail, message: 'fake' } } : { data: { user: session?.user }, error: null }; },
      signOut: async () => { await set(null, 'SIGNED_OUT'); return {}; } } };
} };
