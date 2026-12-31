// 比手畫腳的進入點。一台「畫面」（給比的人看題目、計時），一台以上「按鈕」（答對／Pass、選分鐘、開始）。
// 兩邊用 4 碼代碼配對，只有按鈕會寫遊戲狀態，畫面只讀。
import { onAuthStateChanged, onValue, ref, signInAnonymously } from '../shared/firebase.js';
import { auth, db } from './db.js';
import { $app, render, tick } from './views.js';
import { S } from './state.js';
import './actions.js';
import { ctlJoin, present, tvStart } from './pair.js';

setInterval(() => tick(false), 200);
onValue(ref(db, '.info/connected'), (s) => {
  S.online = s.val() === true;
  if (S.online) {
    S.everOnline = true;
    present();
  }
  tick(true);
});

onValue(ref(db, '.info/serverTimeOffset'), (s) => {
  S.offset = s.val() || 0;
});

onAuthStateChanged(auth, async (u) => {
  if (!u) {
    try {
      await signInAnonymously(auth);
    } catch (e) {
      console.error('anon', e);
      $app.innerHTML =
        '<p class="wrap banner" role="alert" style="margin-top:var(--space-lg)">登入失敗，重新整理再試</p>';
    }
    return;
  }
  if (S.uid === u.uid) return;
  S.uid = u.uid;
  if (S.mode === 'ctl')
    ctlJoin(S.code, !S.code); // 沒有代碼就是「自己玩」
  else if (S.mode === 'tv') tvStart(false);
  else render();
});
