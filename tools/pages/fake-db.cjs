// 假的 Firebase 資料庫：資料放在記憶體，讀寫權限照 firebase-rules.json 判斷。
// 只實作這個專案用到的規則函式；規則用了新的函式會直接報錯，補在 Snap 或 STRING 裡。

const keysOf = (path) =>
  String(path || '')
    .split('/')
    .filter(Boolean);
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const at = (tree, keys) => keys.reduce((v, k) => (v && typeof v === 'object' ? (v[k] ?? null) : null), tree) ?? null;

// Firebase 不存空值：null 與空物件等於沒有這個節點
function prune(v) {
  if (v === null || typeof v !== 'object') return v ?? null;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const p = prune(x);
    if (p !== null) out[k] = p;
  }
  return Object.keys(out).length ? out : null;
}

function put(tree, keys, value) {
  if (!keys.length) return value;
  const node = tree && typeof tree === 'object' ? { ...tree } : {};
  node[keys[0]] = put(node[keys[0]], keys.slice(1), value);
  return node;
}

// 規則裡的 data／newData／root
class Snap {
  constructor(tree, keys) {
    this.tree = tree;
    this.keys = keys;
  }
  val() {
    return at(this.tree, this.keys);
  }
  child(p) {
    return new Snap(this.tree, this.keys.concat(keysOf(p)));
  }
  parent() {
    return new Snap(this.tree, this.keys.slice(0, -1));
  }
  exists() {
    return this.val() !== null;
  }
  hasChild(k) {
    return this.child(k).exists();
  }
  hasChildren(list) {
    return list ? list.every((k) => this.hasChild(k)) : this.val() !== null && typeof this.val() === 'object';
  }
  isString() {
    return typeof this.val() === 'string';
  }
  isNumber() {
    return typeof this.val() === 'number';
  }
  isBoolean() {
    return typeof this.val() === 'boolean';
  }
}

const compiled = new Map();
function evaluate(rule, scope) {
  if (typeof rule === 'boolean') return rule;
  const names = Object.keys(scope);
  const key = names.join() + rule;
  // 規則的 .matches() 等於 JS 的 RegExp.test
  if (!compiled.has(key)) {
    const js = rule.replace(
      /([\w$]+(?:\.(?:child\('[^']*'\)|val\(\)))*)\.matches\((\/(?:\\.|[^/])+\/)\)/g,
      '$2.test($1)',
    );
    compiled.set(key, new Function(...names, 'return (' + js + ')'));
  }
  try {
    return compiled.get(key)(...Object.values(scope)) === true;
  } catch (e) {
    if (e instanceof TypeError && /null/.test(e.message)) return false; // 對空值取 .length 之類：真的規則也是當成不通過
    throw new Error('規則算不出來：' + rule + '\n' + e.message);
  }
}

class FakeDb {
  constructor(rules, now) {
    this.rules = rules;
    this.now = now; // 函式：現在的伺服器時間
    this.data = {};
  }

  get(path) {
    return clone(at(this.data, keysOf(path)));
  }

  // 沿著路徑往下走，回傳經過的每一層規則（named 優先，否則用 $變數）
  walk(keys) {
    const steps = [{ node: this.rules, vars: {}, keys: [] }];
    let node = this.rules;
    let vars = {};
    for (let i = 0; i < keys.length && node; i++) {
      const wild = Object.keys(node).find((k) => k.startsWith('$'));
      if (Object.hasOwn(node, keys[i])) node = node[keys[i]];
      else {
        vars = wild ? { ...vars, [wild]: keys[i] } : vars;
        node = wild ? node[wild] : null;
      }
      if (node) steps.push({ node, vars, keys: keys.slice(0, i + 1) });
    }
    return steps;
  }

  scope(uid, step, after) {
    return {
      auth: uid ? { uid } : null,
      now: this.now(),
      root: new Snap(this.data, []),
      data: new Snap(this.data, step.keys),
      newData: new Snap(after ?? this.data, step.keys),
      ...step.vars,
    };
  }

  canRead(uid, path) {
    return this.walk(keysOf(path)).some((s) => '.read' in s.node && evaluate(s.node['.read'], this.scope(uid, s)));
  }

  // writes = {完整路徑: 值}；全部通過才一起寫，跟 update() 一樣
  write(uid, writes) {
    let after = this.data;
    const now = this.now();
    const fill = (v) =>
      v && typeof v === 'object'
        ? v['.sv'] === 'timestamp'
          ? now
          : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]))
        : v;
    for (const [path, value] of Object.entries(writes)) after = put(after, keysOf(path), fill(value));
    after = prune(after) || {};
    for (const path of Object.keys(writes)) {
      const keys = keysOf(path);
      const steps = this.walk(keys);
      if (!steps.some((s) => '.write' in s.node && evaluate(s.node['.write'], this.scope(uid, s, after))))
        this.deny(path, '.write');
      for (const s of steps) this.validate(uid, s, after, path);
      if (steps.length === keys.length + 1) this.validateBelow(uid, steps[steps.length - 1], after, path);
    }
    this.data = after;
  }

  validate(uid, step, after, path) {
    if (!('.validate' in step.node) || at(after, step.keys) === null) return;
    if (!evaluate(step.node['.validate'], this.scope(uid, step, after)))
      this.deny(path, '.validate（' + step.keys.join('/') + '）');
  }

  validateBelow(uid, step, after, path) {
    const value = at(after, step.keys);
    if (!value || typeof value !== 'object') return;
    const wild = Object.keys(step.node).find((k) => k.startsWith('$'));
    for (const k of Object.keys(value)) {
      const named = Object.hasOwn(step.node, k);
      if (!named && !wild) continue;
      const next = {
        node: named ? step.node[k] : step.node[wild],
        vars: named ? step.vars : { ...step.vars, [wild]: k },
        keys: step.keys.concat(k),
      };
      this.validate(uid, next, after, path);
      this.validateBelow(uid, next, after, path);
    }
  }

  deny(path, why) {
    const e = new Error('PERMISSION_DENIED: ' + path + ' 被規則擋下（' + why + '）');
    e.code = 'PERMISSION_DENIED';
    throw e;
  }
}

module.exports = { FakeDb };
