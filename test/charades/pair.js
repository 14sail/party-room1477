// 配對與連線：開代碼、加入代碼、在線標記。讀失敗不等於沒有資料，不要硬寫（ISSUES.md BE-01）。
import { get, onDisconnect, onValue, ref, set } from '../shared/firebase.js';
import { db } from './db.js';
import { rand, store } from '../shared/util.js';
import { ABC, S, alive, clean, sNow } from './state.js';
import { render, tick } from './views.js';

let unsub = null;
let presPath = '';

function watch() {
  if (unsub) unsub();
  S.g = null;
  S.loaded = false;
  S.err = '';
  const path = `charades/${S.code}`;
  unsub = onValue(
    ref(db, path),
    (s) => {
      S.g = s.val();
      S.loaded = true;
      // 畫面自己的代碼被清掉了（例如很久沒用）：重新佔回來
      if (S.mode === 'tv' && !alive() && S.online)
        set(ref(db, `${path}/t`), sNow())
          .then(present)
          .catch((e) => console.error('re-claim', e));
      tick(true);
    },
    (e) => {
      console.error('watch', e);
      S.err = '讀不到資料';
      tick(true);
    },
  );
  present();
}

export function present() {
  if (!S.uid || !S.code || !(S.mode === 'tv' || S.mode === 'ctl')) return;
  const p = `charades/${S.code}/${S.mode === 'tv' ? 'tv' : 'c'}/${S.uid}`;
  if (presPath && presPath !== p) dropPresence();
  presPath = p;
  const r = ref(db, p);
  onDisconnect(r)
    .remove()
    .then(() => set(r, true))
    .catch((e) => console.error('presence', e));
}

function dropPresence() {
  if (!presPath) return;
  const r = ref(db, presPath);
  presPath = '';
  onDisconnect(r)
    .cancel()
    .catch(() => {});
  set(r, null).catch(() => {});
}

// 離開目前的代碼：拿掉在線標記、停止監聽
export function leave() {
  dropPresence();
  if (unsub) unsub();
  unsub = null;
}

function unwatch() {
  leave();
  S.g = null;
  S.loaded = false;
  S.code = '';
}

export async function tvStart(fresh) {
  S.err = '';
  S.mode = 'tv';
  render();
  if (!S.uid) return; // 還沒登入好就按了：登入完 main.js 會再叫一次
  let c = fresh ? '' : clean(store.get('ch-code'));
  try {
    for (let i = 0; i < 10; i++) {
      if (c.length !== 4) c = rand(4, ABC);
      const s = await get(ref(db, `charades/${c}`));
      const v = s.val();
      if (!v) {
        await set(ref(db, `charades/${c}`), { t: sNow() });
        break;
      }
      if (c === clean(store.get('ch-code'))) break; // 本來就是這台的
      c = '';
    }
    if (c.length !== 4) throw new Error('no code');
  } catch (e) {
    // 讀失敗不等於沒有資料：不要硬寫，讓人看到再試
    console.error('tvStart', e);
    S.err = '連不上，請再試一次';
    render();
    return;
  }
  const old = clean(store.get('ch-code'));
  if (fresh && old && old !== c) set(ref(db, `charades/${old}`), null).catch(() => {});
  S.code = c;
  store.set('ch-code', c);
  store.set('ch-role', 'tv');
  watch();
  render();
}

export async function ctlJoin(c, solo) {
  S.joinErr = '';
  if (!S.uid) {
    // 還沒登入好就按了：先顯示「連線中」，登入完 main.js 會再叫一次
    S.mode = 'ctl';
    S.code = c;
    render();
    return;
  }
  try {
    if (solo) {
      for (let i = 0; i < 10 && !c; i++) {
        const t = rand(4, ABC);
        const s = await get(ref(db, `charades/${t}`));
        if (!s.exists()) c = t;
      }
      if (!c) throw new Error('no code');
      await set(ref(db, `charades/${c}`), { t: sNow() });
    } else {
      const s = await get(ref(db, `charades/${c}`));
      if (!s.exists() || !s.val().t) {
        S.mode = 'join';
        S.joinErr = `找不到 ${c}，看一下畫面上的代碼`;
        render();
        return;
      }
    }
  } catch (e) {
    console.error('join', e);
    S.mode = 'join';
    S.joinErr = '連不上，請再試一次';
    render();
    return;
  }
  S.mode = 'ctl';
  S.code = c;
  S.sub = '';
  store.set('ch-last', c);
  history.replaceState(null, '', `${location.pathname}?c=${c}`);
  watch();
  render();
}

export function home() {
  unwatch();
  S.mode = '';
  S.sub = '';
  S.err = '';
  S.joinErr = '';
  store.set('ch-role', null);
  history.replaceState(null, '', location.pathname);
  try {
    if (document.fullscreenElement) document.exitFullscreen();
  } catch (e) {}
  render();
}
