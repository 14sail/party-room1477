// 管理入口的進入點：按鈕、表單、讀資料。用管理者自己的電子郵件帳號登入，admins/<uid> 為 true 才算管理者
// （只能在 Firebase 後台或 CLI 設），見 SPEC.md 第 4 節「角色與入口」。
import {
  createUserWithEmailAndPassword,
  get,
  onAuthStateChanged,
  onValue,
  ref,
  sendPasswordResetEmail,
  serverTimestamp,
  signInWithEmailAndPassword,
  signOut,
} from '../shared/firebase.js';

import { auth, db, toggle, write } from './db.js';
import { authErrText, forgetPw, setBusy, signedIn } from './login.js';
import { $app, refresh, render } from './render.js';
import { copyText, rand, toast } from '../shared/util.js';
import { KEY_ABC, ROOM_ABC, startEditRoom, today } from './rooms.js';
import { S } from './state.js';
import { SAMPLES } from './library.js';

const subs = [];

const act = {
  reload() {
    location.reload();
  },
  authMode(d) {
    S.drafts.authMode = d.d;
    forgetPw();
  },
  async logout() {
    await signOut(auth);
  },
  pick(d) {
    S.sel = d.id;
    S.asking = '';
    if (S.sel) startEditRoom(S.sel);
    scrollTo(0, 0);
  },
  newRoom() {
    S.showNew = true;
    S.drafts.rname = '';
    setTimeout(() => {
      const el = document.getElementById('f-rname');
      if (el) el.focus();
    });
  },
  cancelNew() {
    S.showNew = false;
  },
  copy(d, el) {
    copyText(el.dataset.url);
    return false;
  },
  async share(d, el) {
    try {
      await navigator.share({ url: el.dataset.url });
    } catch (e) {}
    return false;
  },
  async newKey() {
    const k = rand(10, KEY_ABC);
    if (await write({ [`roomKeys/${S.sel}`]: k }, '換好了')) S.keys[S.sel] = k;
  },
  async invite() {
    await write({ [`hostInvites/${S.sel}/${rand(16, KEY_ABC)}`]: { t: serverTimestamp() } }, '已發出');
  },
  async openRoom() {
    await write({ [`rooms/${S.sel}/info/open`]: true }, '已重新開放');
  },
  editGame(d) {
    S.editing = d.id;
    const g = S.lib[d.id] || {};
    Object.assign(S.drafts, { gname: g.name || '', glines: g.lines || '', gsizes: g.sizes || '' });
    delete S.drafts.gmodes;
    setTimeout(() => {
      const el = document.getElementById('f-gname');
      if (el) el.focus();
    });
  },
  cancelGame() {
    S.editing = '';
  },
  async samples() {
    const w = {};
    SAMPLES.forEach((g, i) => {
      w[`library/sample${i}`] = g;
    });
    await write(w, '已加入');
  },
};

// 要按第二下才做的
const sure = {
  async dropInvite(d) {
    await write({ [`hostInvites/${S.sel}/${d.id}`]: null, [`hostClaims/${S.sel}`]: null }, '已作廢');
  },
  async revoke(d) {
    await write({ [`rooms/${S.sel}/hosts/${d.id}`]: null, [`hostClaims/${S.sel}/${d.id}`]: null }, '已收回');
  },
  async closeRoom() {
    await write({ [`rooms/${S.sel}/info/open`]: false }, '已關閉');
  },
  async rekey() {
    return act.newKey();
  },
  async resetRoom() {
    const b = `rooms/${S.sel}/`;
    await write(
      { [`${b}log`]: null, [`${b}play`]: null, [`${b}show`]: null, [`${b}focus`]: null, [`${b}gifts`]: null },
      '已重置',
    );
  },
  async dropRoom() {
    const c = S.sel;
    const w = { [`rooms/${c}`]: null, [`roomKeys/${c}`]: null, [`hostInvites/${c}`]: null, [`hostClaims/${c}`]: null };
    if (await write(w, '已刪除')) S.sel = '';
  },
  async dropGame() {
    if (await write({ [`library/${S.editing}`]: null }, '已刪除')) S.editing = '';
  },
};

const form = {
  async login() {
    const email = (document.getElementById('f-email').value || '').trim();
    const pw = document.getElementById('f-pw').value;
    if (!email) {
      toast('輸入電子郵件');
      return false;
    }
    if (!pw) {
      toast('輸入密碼');
      return false;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email, pw);
      forgetPw();
    } catch (e) {
      console.error('signIn error', e);
      toast(authErrText(e));
      return false;
    } finally {
      setBusy(false);
    }
  },
  async signup() {
    const email = (document.getElementById('f-email').value || '').trim();
    const pw = document.getElementById('f-pw').value;
    const pw2 = document.getElementById('f-pw2').value;
    if (!email) {
      toast('輸入電子郵件');
      return false;
    }
    if (pw.length < 6) {
      toast('密碼至少 6 個字');
      return false;
    }
    if (pw !== pw2) {
      toast('兩次密碼不一樣');
      return false;
    }
    setBusy(true);
    try {
      await createUserWithEmailAndPassword(auth, email, pw);
      forgetPw();
      S.drafts.authMode = 'in';
    } catch (e) {
      console.error('signup error', e);
      toast(authErrText(e));
      return false;
    } finally {
      setBusy(false);
    }
  },
  async resetPw() {
    const email = (document.getElementById('f-email').value || '').trim();
    if (!email) {
      toast('輸入電子郵件');
      return false;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email);
      toast('寄出了，去信箱收信');
      S.drafts.authMode = 'in';
    } catch (e) {
      console.error('reset error', e);
      toast(authErrText(e));
      return false;
    } finally {
      setBusy(false);
    }
  },
  async newRoom() {
    const name = (S.drafts.rname || '').trim();
    const date = today(); // 開房日自動記，只拿來排序與顯示
    if (!name) {
      toast('先取名字');
      return false;
    }
    let code;
    do code = rand(6, ROOM_ABC);
    while (S.rooms[code]);
    if (
      await write(
        {
          [`rooms/${code}/info`]: { name, date, open: true, tv: false, gift: false },
          [`roomKeys/${code}`]: rand(10, KEY_ABC),
        },
        '開好了',
      )
    ) {
      S.showNew = false;
      S.sel = code;
      startEditRoom(code);
    }
  },
  async renameRoom() {
    const name = (S.drafts.ename || '').trim();
    if (!name) {
      toast('名稱不能空著');
      return false;
    }
    await write({ [`rooms/${S.sel}/info/name`]: name }, '已存');
  },
  async saveGame(f) {
    const name = (S.drafts.gname || '').trim();
    const modes = [...f.querySelectorAll('[data-mode]')]
      .filter((x) => x.checked)
      .map((x) => x.dataset.mode)
      .join(',');
    if (!name) {
      toast('先取名字');
      return false;
    }
    if (!modes) {
      toast('至少選一種對陣方式');
      return false;
    }
    const lines = (S.drafts.glines || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n');
    const old = S.lib[S.editing] || {};
    const g = { name, kind: 'phys', modes };
    if (lines) g.lines = lines;
    if ((S.drafts.gsizes || '').trim()) g.sizes = S.drafts.gsizes.trim();
    if (old.room) g.room = old.room;
    const id =
      S.editing === 'new' ? `g${Date.now().toString(36)}${rand(4, 'abcdefghijkmnpqrstuvwxyz23456789')}` : S.editing;
    if (await write({ [`library/${id}`]: g }, '已存')) S.editing = '';
  },
};

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-tab]');
  if (t) {
    S.tab = t.dataset.tab;
    S.editing = '';
    S.asking = '';
    render();
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const k = b.dataset.act;
  const d = b.dataset;
  const key = k + (d.id || '');
  let r;
  if (sure[k]) {
    if (S.asking === key && Date.now() - S.askedAt < 5000) {
      S.asking = '';
      r = await sure[k](d, b);
    } else {
      S.asking = key;
      S.askedAt = Date.now();
      render();
      setTimeout(() => {
        if (S.asking === key && Date.now() - S.askedAt >= 4900) {
          S.asking = '';
          render();
        }
      }, 5000);
      return;
    }
  } else {
    S.asking = '';
    r = await act[k](d, b);
  }
  if (r !== false) render();
});

$app.addEventListener('submit', async (e) => {
  e.preventDefault();
  e.target.querySelectorAll('[data-draft]').forEach((el) => {
    S.drafts[el.dataset.draft] = el.value;
  }); // 以輸入框當下的字為準
  const r = await form[e.target.dataset.form](e.target);
  if (r !== false) {
    if (document.activeElement) document.activeElement.blur();
    render();
  }
});

$app.addEventListener('input', (e) => {
  const k = e.target.dataset.draft;
  if (k) S.drafts[k] = e.target.value;
});

$app.addEventListener('change', async (e) => {
  if (e.target.dataset.gift === undefined || !S.sel) return;
  await write({ [`rooms/${S.sel}/info/gift`]: e.target.checked }, '已存');
  render();
});

$app.addEventListener('change', async (e) => {
  if (e.target.dataset.see === undefined || !S.sel) return;
  await toggle(`rooms/${S.sel}/info/hide`, e.target.dataset.see, !e.target.checked);
  render(); // 寫失敗時把勾勾還原成資料庫的樣子
});

$app.addEventListener('change', async (e) => {
  if (e.target.dataset.char === undefined || !S.sel) return;
  await toggle(`rooms/${S.sel}/info/chars`, e.target.dataset.char, e.target.checked);
  render(); // 寫失敗時把勾勾還原成資料庫的樣子
});

$app.addEventListener('change', (e) => {
  if (e.target.dataset.mode) {
    S.drafts.gmodes = [...document.querySelectorAll('[data-mode]')]
      .filter((x) => x.checked)
      .map((x) => x.dataset.mode)
      .join(',');
  }
});

$app.addEventListener('focusout', () =>
  setTimeout(() => {
    if (render.missed) refresh();
  }, 80),
);

function watch() {
  subs.forEach((f) => f());
  subs.length = 0;
  if (!S.isAdmin) return;
  const on = (path, fn) =>
    subs.push(
      onValue(
        ref(db, path),
        (s) => {
          fn(s.val() || {});
          refresh();
        },
        (e) => {
          console.error(path, e);
          S.loadErr = '讀不到資料';
          render();
        },
      ),
    );
  on('rooms', (v) => {
    S.rooms = v;
  });
  on('roomKeys', (v) => {
    S.keys = v;
  });
  on('hostInvites', (v) => {
    S.invites = v;
  });
  on('library', (v) => {
    S.lib = v;
  });
}

onValue(ref(db, '.info/connected'), (s) => {
  S.online = s.val() === true;
  if (S.online) S.everOnline = true;
  refresh();
});

onAuthStateChanged(auth, async (user) => {
  try {
    S.me = signedIn() ? signedIn().uid : null;
    S.isAdmin = false;
    if (S.me) {
      const s = await get(ref(db, `admins/${S.me}`));
      S.isAdmin = s.val() === true;
    }
    S.loadErr = '';
  } catch (e) {
    console.error('load error', e);
    S.loadErr = '連不上，請檢查網路';
  }
  S.authReady = true;
  watch();
  render();
});
