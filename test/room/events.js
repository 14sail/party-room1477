// 點擊、送出、輸入怎麼分派到 actions.js 和各遊戲。
import { ref, runTransaction } from '../shared/firebase.js';
import { base, db, save } from './db.js';
import { $app, $focus, $invite, $me, $sound } from './page.js';
import { S } from './state.js';
import { store, toast } from '../shared/util.js';
import { Sfx, soundOn } from './sound.js';
import { fc, hostPlays, myPid, role } from './data.js';
import { render } from './render.js';
import { renderFocus } from './focus.js';
import { act, change, form, introToGame, sure } from './actions.js';
import { APP_ACT, APP_FORM, APP_INPUT, isGo } from './catalog.js';

$focus.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fc]');
  if (b && b.dataset.fc === 'close') {
    if (role() === 'host') S.preview = false;
    else {
      const f = fc();
      if (f) {
        S.leftFocus = String(f.t);
        store.set('room-left', S.leftFocus);
      }
    }
    renderFocus();
    render();
    return;
  }
  const a = e.target.closest('[data-act]');
  if (a) handleAct(a);
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$focus.hidden && role() !== 'tv') {
    const b = $focus.querySelector('[data-fc="close"]');
    if (b) b.click();
  } else if (e.key === 'Escape' && S.sheet) {
    act.sheetClose();
    render();
  }
});

// 「下一步」按完會馬上換成別的動作：手快連點兩下，第二下不能算到新的那顆（同一顆連按可以，例如答對）
let nextAct = '';
let nextAt = 0;

async function handleAct(b) {
  if (b.disabled) return;
  const k = b.dataset.act;
  if (b.closest('.next')) {
    if (Date.now() - S.goAt < 600) return; // 按鈕剛換成別的（別台裝置換的也算），手指是要按原本那顆
    if (k !== nextAct && Date.now() - nextAt < 500) return;
    nextAct = k;
    nextAt = Date.now();
  }
  const d = b.dataset;
  const kk = k + (d.id || '') + (d.hold || ''); // 問的話換了（還沒搶變成還沒答），要重新按兩下
  if (S.busy) {
    toast('還在存，等一下');
    return;
  }
  let r;
  const hold = d.hold !== undefined; // 自己還沒作答就要結束這一輪：也要按兩下（catalog.js 的 next）
  if (sure[k] || hold) {
    const waited = Date.now() - S.askedAt;
    if (S.asking !== kk || waited >= 5000) {
      S.asking = kk;
      S.askedAt = Date.now();
      render();
      setTimeout(() => {
        if (S.asking === kk && Date.now() - S.askedAt >= 4900) {
          S.asking = '';
          render();
        }
      }, 5000);
      return;
    }
    if (hold && waited < 400) return; // 手快連點不算確認
  }
  const inGame = b.closest('.sec-game .sec-body'); // 「更多」裡遊戲自己的按鈕：按完回到遊戲
  const run = sure[k] || act[k] || APP_ACT[k];
  if (run) {
    S.asking = '';
    S.busy = true;
    try {
      r = await run(d, b);
      if (r !== false && inGame) S.sheet = '';
      if (r !== false && isGo(k)) {
        await introToGame();
        S.setOpen = null;
        if (hostPlays() && myPid()) scrollTo(0, 0);
      }
    } finally {
      S.busy = false;
    }
  }
  if (r !== false) render();
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (t && !$focus.contains(t)) {
    S.tab = t.dataset.tab;
    S.asking = '';
    S.sheet = '';
    S.openRow = '';
    render();
    scrollTo(0, 0);
    return;
  }
  const b = e.target.closest('[data-act]');
  if (b && ($app.contains(b) || $me.contains(b))) handleAct(b);
});

$app.addEventListener('change', async (e) => {
  const k = e.target.dataset.actChange;
  if (k && change[k]) {
    await change[k](e.target);
    render();
  }
  if (e.target.dataset.ngmode)
    S.drafts.ngModes = [...document.querySelectorAll('[data-ngmode]')]
      .filter((x) => x.checked)
      .map((x) => x.dataset.ngmode)
      .join(',');
});

$app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const k = e.target.dataset.form;
  e.target.querySelectorAll('[data-draft]').forEach((el) => {
    S.drafts[el.dataset.draft] = el.value;
  }); // 以輸入框當下的字為準（注音、貼上不一定每次都有 input 事件）
  if (S.busy) {
    toast('還在存，等一下');
    return;
  }
  S.busy = true;
  let r;
  try {
    r = await (form[k] || APP_FORM[k])(e.target, e.submitter);
  } finally {
    S.busy = false;
  }
  if (r !== false) {
    if (
      document.activeElement &&
      document.activeElement.tagName !== 'BODY' &&
      !/^(f-add)$/.test(document.activeElement.id)
    )
      document.activeElement.blur();
    render();
  }
});

let boardTimer;

$app.addEventListener('input', (e) => {
  const k = e.target.dataset.draft;
  if (k) S.drafts[k] = e.target.value;
  if (e.target.id === 'f-board') {
    clearTimeout(boardTimer);
    boardTimer = setTimeout(() => {
      const f = fc();
      if (f && f.p === 'text')
        save(() =>
          runTransaction(ref(db, `${base()}/focus`), (c) =>
            c && c.p === 'text' ? { ...c, x: S.drafts.board || '' } : undefined,
          ),
        );
    }, 250);
  }
  if (APP_INPUT[e.target.dataset.app]) APP_INPUT[e.target.dataset.app](e.target);
});

$invite.addEventListener('click', () => {
  S.inviteOpen = !S.inviteOpen;
  render();
  if (S.inviteOpen) scrollTo(0, 0);
});

$sound.addEventListener('click', async () => {
  S.hostSound = !S.hostSound;
  store.set('room-sound', S.hostSound ? '1' : null);
  render();
  renderFocus(); // 關掉時配樂也停
  if (S.hostSound) {
    await Sfx.unlock();
    await Sfx.ready('ding'); // 第一次打開，音檔還在載
    Sfx.play('ding');
  }
});

document.addEventListener(
  'click',
  () => {
    if (soundOn()) Sfx.unlock();
  },
  true,
);
