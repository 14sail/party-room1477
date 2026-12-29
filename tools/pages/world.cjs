// 一個「聚會現場」：一份假資料庫，加上好幾台裝置（每台一個獨立瀏覽器環境）。
// 時間由測試控制，不會自己走；亂數固定，同樣的步驟每次結果都一樣。
const fs = require('fs');
const path = require('path');
const { FakeDb } = require('./fake-db.cjs');

const ORIGIN = 'https://party.test';
const SDK = fs.readFileSync(path.join(__dirname, 'fake-sdk.js'), 'utf8');
const TYPES = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  png: 'image/png',
  mp3: 'audio/mpeg',
};

// 在頁面最前面執行：固定亂數、記下播了哪些音效、念了哪些字
function prepare() {
  let seed = 12345;
  const next = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0);
  Math.random = () => next() / 4294967296;
  crypto.getRandomValues = (a) => {
    for (let i = 0; i < a.length; i++) a[i] = next() >>> 8;
    return a;
  };
  window.__heard = [];
  const realFetch = window.fetch;
  window.fetch = (url, o) =>
    /\.mp3$/.test(url)
      ? Promise.resolve({ ok: true, arrayBuffer: async () => String(url).split('/').pop() })
      : realFetch(url, o);
  window.AudioContext = class {
    state = 'running';
    decodeAudioData = async (name) => name;
    resume = async () => {};
    createGain = () => ({ gain: {}, connect() {} });
    createBufferSource = () => ({
      connect() {},
      start() {
        window.__heard.push(this.buffer);
      },
    });
  };
  const speech = {
    speaking: false,
    pending: false,
    getVoices: () => [],
    addEventListener() {},
    cancel() {},
    resume() {},
  };
  speech.speak = (u) => window.__heard.push('念「' + u.text + '」');
  Object.defineProperty(window, 'speechSynthesis', { value: speech });
  Element.prototype.requestFullscreen = async () => {};
}

// 在頁面裡執行：整頁內容＋每個元素算出來的樣式與位置
function capture(withStyles) {
  const clean = (s) => s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/\s+/g, ' ');
  const root = document.documentElement;
  const out = {
    title: document.title,
    url: location.href,
    html: clean(root.cloneNode(false).outerHTML) + clean(document.body.outerHTML),
    heard: window.__heard.splice(0),
    styles: [],
  };
  if (!withStyles) return out;
  const text = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo);
    if (pseudo && cs.content === 'none') return '';
    let s = '';
    for (const p of [...cs].sort()) s += p + ':' + cs.getPropertyValue(p) + ';';
    return s;
  };
  for (const el of [root, ...document.body.querySelectorAll('*')]) {
    if (/^(SCRIPT|STYLE|LINK|NOSCRIPT|TITLE)$/i.test(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    out.styles.push([
      el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + (el.getAttribute('class') || ''),
      [r.x, r.y, r.width, r.height].map(Math.round).join() +
        ';' +
        text(el) +
        '|' +
        text(el, '::before') +
        '|' +
        text(el, '::after'),
    ]);
  }
  return out;
}

class World {
  // dir = 專案根目錄（要比對舊版時，是舊版匯出的資料夾）
  constructor(browser, dir, { styles = false } = {}) {
    Object.assign(this, {
      browser,
      dir,
      styles,
      time: Date.UTC(2026, 0, 10, 12),
      pending: 0,
      devices: [],
      snaps: [],
      problems: [],
      accounts: {},
    });
    this.db = new FakeDb(
      JSON.parse(fs.readFileSync(path.join(dir, 'firebase-rules.json'), 'utf8')).rules,
      () => this.time,
    );
  }

  // 開一台裝置。name 同時是它的使用者 id
  async open(name, url, { width = 390, height = 844, store = {}, user = null } = {}) {
    const context = await this.browser.newContext({
      viewport: { width, height },
      reducedMotion: 'reduce',
      hasTouch: true,
      locale: 'zh-TW',
      timezoneId: 'Asia/Taipei',
    });
    await context.clock.install({ time: this.time - 1000 });
    await context.clock.pauseAt(this.time);
    const device = new Device(this, name, context, user);
    await context.route('**/*', (route) => this.serve(route));
    await context.exposeBinding('__fb', (_, op, args) => this.handle(device, op, JSON.parse(args)));
    await context.addInitScript(prepare);
    await context.addInitScript((n) => (window.__device = n), name);
    await context.addInitScript((s) => {
      if (!sessionStorage.ready) Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v));
      sessionStorage.ready = 1;
    }, store);
    device.page = await context.newPage();
    device.page.setDefaultTimeout(4000);
    device.page.on('pageerror', (e) => this.problems.push(name + '：' + (e.stack || e.message)));
    device.page.on('console', (m) => m.type() === 'error' && this.problems.push(name + '：' + m.text()));
    this.devices.push(device);
    await device.page.goto(ORIGIN + '/test/' + url);
    await this.tick(300);
    return device;
  }

  async serve(route) {
    const url = new URL(route.request().url());
    // 三個 firebase-*.js 都轉到同一份，監聽清單才不會各有各的
    if (url.pathname === '/fake-sdk.js')
      return route.fulfill({ contentType: TYPES.js, headers: { 'access-control-allow-origin': '*' }, body: SDK });
    if (/^\/firebasejs\//.test(url.pathname))
      return route.fulfill({
        contentType: TYPES.js,
        headers: { 'access-control-allow-origin': '*' },
        body: `export * from '${ORIGIN}/fake-sdk.js';`,
      });
    if (url.origin !== ORIGIN) return route.fulfill({ contentType: TYPES.css, body: '' }); // 字型：不等網路
    const file = path.join(this.dir, decodeURIComponent(url.pathname));
    if (this.offline && this.offline.test(url.pathname)) return route.abort(); // 情境要試「這個檔載不到」
    if (!fs.existsSync(file)) {
      if (url.pathname !== '/favicon.ico') this.problems.push('找不到檔案 ' + url.pathname);
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({
      contentType: TYPES[path.extname(file).slice(1)] || 'application/octet-stream',
      body: fs.readFileSync(file),
    });
  }

  // 頁面的 Firebase 動作
  async handle(device, op, a) {
    this.pending++;
    try {
      const uid = device.user && device.user.uid;
      const value = (v) => ({ value: JSON.stringify(v) });
      if (op === 'whoami') return value(device.user);
      if (op === 'signIn' || op === 'signUp') {
        // 情境可以讓登入慢一點回；等的時候不算「還沒跑完」，不然 settle 會一直等
        if (this.authGate) {
          this.pending--;
          await this.authGate;
          this.pending++;
        }
        if (a.anonymous) device.user = { uid: device.name, isAnonymous: true };
        else {
          if (op === 'signUp') this.accounts[a.email] = { uid: 'new-' + device.name, password: a.password };
          const acc = this.accounts[a.email];
          if (!acc || acc.password !== a.password) return { error: 'bad login', code: 'auth/invalid-credential' };
          device.user = { uid: acc.uid, email: a.email, isAnonymous: false };
        }
        return value(device.user);
      }
      if (op === 'signOut') return ((device.user = null), value(null));
      if (op === 'listen') {
        device.subs.set(a.id, { path: a.path, last: undefined });
        await this.publish();
        return value(null);
      }
      if (op === 'unlisten') return (device.subs.delete(a.id), value(null));
      if (!device.online) return new Promise(() => {}); // 斷線：真的 Firebase 也是一直等
      if (op === 'get')
        return this.db.canRead(uid, a)
          ? value(this.db.get(a))
          : { error: 'PERMISSION_DENIED', code: 'PERMISSION_DENIED' };
      if (op === 'peek') return value(this.db.get(a));
      if (op === 'swap') {
        if (JSON.stringify(this.db.get(a.path)) !== JSON.stringify(a.before)) return value(false);
        this.db.write(uid, { [a.path]: a.next });
      } else if (op === 'write') this.db.write(uid, a);
      await this.publish();
      return value(true);
    } catch (e) {
      if (!e.code) this.problems.push(e.message);
      return { error: e.message, code: e.code };
    } finally {
      this.pending--;
    }
  }

  // 把有變的資料推給每一台正在看的裝置
  async publish() {
    for (const d of this.devices.filter((d) => d.page)) {
      for (const [id, s] of [...d.subs]) {
        const info = { '.info/connected': d.online, '.info/serverTimeOffset': 0 };
        if (!(s.path in info) && !d.online) continue;
        const ok = s.path in info || this.db.canRead(d.user && d.user.uid, s.path);
        const json = ok ? JSON.stringify(s.path in info ? info[s.path] : this.db.get(s.path)) : 'denied';
        if (json === s.last) continue;
        s.last = json;
        if (!ok) d.subs.delete(id);
        await d.page.evaluate(
          ([id, j, e]) => window.__fbPush(id, j, e),
          [id, ok ? json : null, ok ? null : 'PERMISSION_DENIED'],
        );
      }
    }
  }

  async settle() {
    for (let quiet = 0; quiet < 2;) {
      await Promise.all(this.devices.map((d) => d.page.evaluate(() => new Promise((r) => queueMicrotask(r)))));
      quiet = this.pending ? 0 : quiet + 1;
    }
  }

  // 時間往前走；jump 只讓每個計時器跑一次（長時間倒數用）
  async tick(ms, jump) {
    await this.settle();
    for (let left = ms; left > 0;) {
      const step = jump ? left : Math.min(left, 100);
      this.time += step;
      left -= step;
      await Promise.all(this.devices.map((d) => (jump ? d.page.clock.fastForward(step) : d.page.clock.runFor(step))));
      await this.settle();
    }
  }

  // 測試直接改資料庫（不經規則），模擬別台裝置或後台
  async edit(fn) {
    fn(this.db.data);
    await this.publish();
    await this.tick(100);
  }

  // 記下每一台現在的畫面
  async snap(label) {
    for (const d of this.devices)
      this.snaps.push({ label: label + '・' + d.name, ...(await d.page.evaluate(capture, this.styles)) });
    this.snaps.push({ label: label + '・資料庫', html: JSON.stringify(this.db.data), heard: [], styles: [] });
  }

  // 這一步本來就會有錯誤訊息（例如規則擋下）：確認有出現，然後清掉
  expectProblem(pattern) {
    const hit = this.problems.filter((p) => pattern.test(p));
    if (!hit.length) throw new Error('應該要有錯誤訊息 ' + pattern + '，但是沒有');
    this.problems = this.problems.filter((p) => !pattern.test(p));
  }

  async close() {
    await Promise.all(this.devices.map((d) => d.context.close()));
  }
}

class Device {
  constructor(world, name, context, user) {
    Object.assign(this, { world, name, context, user, online: true, subs: new Map() });
  }

  // 按一下（selector 或畫面上的字），等資料存好、畫面更新完
  async tap(target) {
    const css = /^[#.[]|^button|^label/.test(target);
    const el = (css ? this.page.locator(target) : this.page.getByRole('button', { name: target, exact: true })).first();
    // 「下一步」換成別的動作後0.6 秒內不收（防連點），人不會按這麼快
    if (await el.evaluate((b) => !!b.closest('.next'))) await this.world.tick(700);
    await el.click();
    await this.world.tick(100);
  }

  // 按 data-act 按鈕；more 是其他 data-*，例如 {id: 'p1'}
  act(name, more = {}) {
    return this.tap(
      '[data-act="' +
        name +
        '"]' +
        Object.entries(more)
          .map(([k, v]) => '[data-' + k + '="' + v + '"]')
          .join('') +
        ':not(:disabled)',
    );
  }

  // 危險動作要按兩下
  async sure(name, more) {
    await this.act(name, more);
    await this.act(name, more);
  }

  async type(selector, text) {
    await this.page.fill(selector, text);
    await this.world.tick(400);
  }

  async choose(selector, value) {
    await this.page.selectOption(selector, value);
    await this.world.tick(100);
  }

  async setOnline(on) {
    this.online = on;
    await this.world.publish();
    await this.world.tick(100);
  }

  // 畫面上看得到這些字
  async sees(...texts) {
    const all = await this.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    for (const t of texts)
      if (!all.includes(t)) throw new Error(this.name + ' 畫面上沒有「' + t + '」，現在是：' + all.slice(0, 300));
  }

  async notSees(...texts) {
    const all = await this.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    for (const t of texts) if (all.includes(t)) throw new Error(this.name + ' 畫面上不該有「' + t + '」');
  }
}

module.exports = { World };
