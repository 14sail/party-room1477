// 假的 Firebase SDK：頁面從 gstatic 載入 firebase-*.js 時，測試改給這一份。
// 每個動作都交給測試程式（window.__fb）去跑假資料庫。
const call = async (op, args) => {
  const r = await window.__fb(op, JSON.stringify(args ?? null));
  if (r.error) throw Object.assign(new Error(r.error), { code: r.code });
  return r.value === undefined ? null : JSON.parse(r.value);
};

// 真的 Firebase 會把鍵是連續數字的物件讀成陣列，這裡照做
const revive = (v) => {
  if (v === null || typeof v !== 'object') return v;
  const keys = Object.keys(v);
  const max = Math.max(...keys.map(Number));
  const list = keys.every((k) => /^\d+$/.test(k)) && max < keys.length * 2;
  const out = list ? [] : {};
  keys.forEach((k) => (out[k] = revive(v[k])));
  return out;
};
const snapshot = (v) => ({ val: () => revive(v), exists: () => v !== null });

// ---- app ----
export const initializeApp = (config, name) => ({ config, name });

// ---- database ----
export const getDatabase = () => ({});
export const ref = (_, path = '') => ({ path });
export const serverTimestamp = () => ({ '.sv': 'timestamp' });
export const get = async (r) => snapshot(await call('get', r.path));
export const set = (r, value) => call('write', { [r.path]: value });
export const update = (r, values) =>
  call('write', Object.fromEntries(Object.entries(values).map(([k, v]) => [r.path ? r.path + '/' + k : k, v])));
let pushed = 0; // 編號加上裝置名稱：兩台同一刻新增的，跟真的 Firebase 一樣不會撞在一起
export const push = (r) => ({ path: r.path, key: '-K' + String(Date.now()) + String(++pushed).padStart(4, '0') + window.__device });
export const onDisconnect = () => ({ remove: async () => {}, cancel: async () => {} });

const listeners = new Map();
let nextId = 0;
window.__fbPush = (id, json, error) => {
  const l = listeners.get(id);
  if (!l) return;
  if (error) {
    listeners.delete(id);
    l.fail?.(Object.assign(new Error(error), { code: 'PERMISSION_DENIED' }));
  } else l.ok(snapshot(JSON.parse(json)));
};
export const onValue = (r, ok, fail) => {
  const id = ++nextId;
  listeners.set(id, { ok, fail });
  call('listen', { id, path: r.path });
  return () => {
    listeners.delete(id);
    call('unlisten', { id });
  };
};

export const runTransaction = async (r, fn) => {
  for (let i = 0; i < 25; i++) {
    const before = await call('peek', r.path);
    const next = fn(revive(before));
    if (next === undefined) return { committed: false, snapshot: snapshot(before) };
    if (await call('swap', { path: r.path, before, next })) return { committed: true, snapshot: snapshot(next) };
  }
  throw new Error('transaction: too many retries');
};

// ---- auth ----
const auth = { currentUser: null };
const watchers = [];
const signIn = (user) => {
  auth.currentUser = user;
  watchers.forEach((f) => f(user));
  return { user };
};
export const getAuth = () => auth;
export const onAuthStateChanged = (_, f) => {
  watchers.push(f);
  call('whoami').then((u) => ((auth.currentUser = u), f(u)));
};
export const signInAnonymously = async () => signIn(await call('signIn', { anonymous: true }));
export const signInWithEmailAndPassword = async (_, email, password) =>
  signIn(await call('signIn', { email, password }));
export const createUserWithEmailAndPassword = async (_, email, password) =>
  signIn(await call('signUp', { email, password }));
export const sendPasswordResetEmail = async () => {};
export const signOut = async () => {
  await call('signOut');
  signIn(null);
};
