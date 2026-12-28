// 遊戲房間的進入點（SPEC.md 第 4 節）。資料在 rooms/<房號>/，權限全靠資料庫規則。
import { onAuthStateChanged, onValue, ref, signInAnonymously } from '../shared/firebase.js';
import { auth, db } from './db.js';
import { S } from './state.js';
import { enter } from './enter.js';
import { refresh, render } from './render.js';
import './events.js';
import './tv.js';
import '../games/index.js';

onValue(ref(db, '.info/connected'), (s) => {
  S.online = s.val() === true;
  if (S.online) S.everOnline = true;
  if (S.phase === 'in') refresh();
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
      S.phase = 'autherr';
      render();
    }
    return;
  }
  if (S.uid === u.uid) return;
  S.uid = u.uid;
  await enter();
});

render();
