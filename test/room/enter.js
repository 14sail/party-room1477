// 進房、監聽資料、資料來了要做的事。
import { get, onValue, ref, serverTimestamp, set } from '../shared/firebase.js';
import { base, db } from './db.js';
import { store, toast } from '../shared/util.js';
import { ENTRY_KEY, HOST_KEY, S, params } from './state.js';
import { cur, fc, isHost, myPid, role, teams } from './data.js';
import { APPS, curApp } from './catalog.js';
import { refresh, render } from './render.js';
import { renderFocus } from './focus.js';
import { trackLogs } from './pop.js';
import { screenGate, tvGate } from './tv.js';

async function canRead() {
  try {
    await get(ref(db, `${base()}/info`));
    return true;
  } catch (e) {
    return false;
  }
}

export async function enter() {
  if (!S.code) {
    S.phase = 'noroom';
    return render();
  }
  let ok = await canRead();
  if (HOST_KEY) {
    const amHost =
      ok && ((await get(ref(db, `${base()}/hosts/${S.uid}`)).catch(() => null)) || { exists: () => false }).exists();
    if (!amHost && !S.hostYes) {
      S.phase = 'hostask';
      return render();
    } // 主持人連結大家共用：先問一句
    if (!amHost) {
      try {
        await set(ref(db, `${base()}/hosts/${S.uid}`), { token: HOST_KEY, t: serverTimestamp(), play: false });
        ok = true;
        toast('你是主持人了');
      } catch (e) {
        console.error('host claim', e);
        if (!ok) {
          S.phase = 'badinvite';
          return render();
        }
      }
    }
    params.delete('h');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '')); // 邀請碼不留在網址上
  }
  if (!ok && ENTRY_KEY) {
    try {
      await set(ref(db, `${base()}/joined/${S.uid}`), ENTRY_KEY);
      ok = true;
    } catch (e) {
      console.error('join', e);
    }
  }
  if (!ok) {
    S.phase = ENTRY_KEY ? 'badkey' : 'nokey';
    return render();
  }
  store.set('room-last', S.code);
  S.phase = 'in';
  subscribe();
}

let subs = [];

function subscribe() {
  subs.forEach((f) => f());
  subs = [];
  subs.push(
    onValue(
      ref(db, base()),
      (s) => {
        const first = !S.room;
        S.room = s.val() || {};
        if (first) firstLoad();
        onRoom();
      },
      (e) => {
        console.error('room read', e);
        S.room = null;
        S.phase = 'lost';
        render();
        renderFocus();
      },
    ),
  );
  subs.push(
    onValue(
      ref(db, 'library'),
      (s) => {
        S.lib = s.val() || {};
        refresh();
        renderFocus();
      },
      () => {},
    ),
  );
}

let keySub = null;

function watchKey() {
  if (isHost() && !keySub)
    keySub = onValue(
      ref(db, `roomKeys/${S.code}`),
      (s) => {
        S.entryKey = s.val() || '';
        refresh();
        renderFocus();
      },
      () => {
        S.entryKey = '';
      },
    );
}

function firstLoad() {
  watchKey();
  if (role() === 'tv') tvGate();
}

let lastCurT = null;
let lastFocusKey = null;

function onRoom() {
  watchKey();
  if (S.drafts.board === undefined && fc() && fc().p === 'text') S.drafts.board = fc().x || '';
  const editingDraft =
    document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.draft : '';
  teams().forEach((t) => {
    if (editingDraft !== `tn${t.id}`) S.drafts[`tn${t.id}`] = t.n;
  });
  // 主持人開新遊戲：玩家自動切到遊戲分頁一次
  const c = cur();
  const ct = c ? c.t : 0; // 0 是還沒開遊戲；null 是剛進房，這時不跳
  if (ct !== lastCurT) {
    if (ct && lastCurT !== null && role() === 'player' && myPid()) S.tab = 'game';
    lastCurT = ct;
  }
  // 要用手機操作的遊戲一開打，玩家切到遊戲分頁（投影不蓋住它）
  const f = fc();
  const fk = f ? f.p + f.t : '';
  if (fk !== lastFocusKey) {
    if (lastFocusKey !== null && f && f.p === 'game' && curApp() && curApp().phone && role() === 'player' && myPid())
      S.tab = 'game';
    // 主持人停止投影：玩家回計分榜；手機遊戲正在玩、或正在寫交換禮物就不跳走
    if (lastFocusKey && !f && role() === 'player' && S.tab !== 'gift' && !(curApp() && curApp().phone)) S.tab = 'score';
    lastFocusKey = fk;
  }
  Object.values(APPS).forEach((a) => a.onRoom && a.onRoom());
  screenGate();
  trackLogs();
  refresh();
  renderFocus();
}
