// 四子棋：人對人，或隊對隊（隊內輪流，或只讓小隊長下）。輪到誰，誰的手機才能下
import {
  $focus,
  APPS,
  APP_ACT,
  S,
  Sfx,
  askBtn,
  base,
  capOnly,
  db,
  hostPlays,
  info,
  members,
  myPid,
  nameOf,
  player,
  players,
  plays,
  role,
  sNow,
  sure,
  team,
  teamName,
  teamOf,
  teamPlay,
  teams,
  whyNot,
  write,
} from '../../room/api.js';

import { ref, runTransaction } from '../../shared/firebase.js';
import { esc, sleep, toast } from '../../shared/util.js';
import about from './info.js';
import { ICON } from '../../shared/icons.js';

const W = 7;
const Hh = 6;
const TWICE = 600; // 棋盤剛換這麼短的時間內，同一支手機再點當作連點
const st = () => plays().c4 || {};
const sides = (c) => (c.sides ? [c.sides[0], c.sides[1]] : []);

function moverOf(c, s) {
  const side = sides(c)[s];
  if (!side) return '';
  if (side.k === 'p') return player(side.id) ? side.id : '';
  const t = team(side.id);
  const list = members(side.id);
  if (c.how === 'cap' && t && list.some((p) => p.id === t.cap)) return t.cap;
  return list.length ? list[((c.rot || [0, 0])[s] || 0) % list.length].id : '';
}

const sideName = (c, s) => {
  const side = sides(c)[s];
  return !side ? '' : (side.k === 'p' ? nameOf(side.id) : teamName(side.id)) || '已離開';
};

function winLine(b, i) {
  const me = b[i];
  const r0 = Math.floor(i / W);
  const c0 = i % W;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    const cells = [i];
    for (const s of [1, -1])
      for (let k = 1; k < 4; k++) {
        const r = r0 + dr * k * s;
        const c = c0 + dc * k * s;
        if (r < 0 || r >= Hh || c < 0 || c >= W || b[r * W + c] !== me) break;
        cells.push(r * W + c);
      }
    if (cells.length >= 4) return cells;
  }
  return null;
}

const boardHtml = (c, cols) => {
  const b = c.b || '0'.repeat(42);
  const win = (c.line || '').split(',').map(Number);
  const lastI = c.last === undefined ? -1 : c.last;
  return `${cols || ''}<div class="c4" role="img" aria-label="棋盤">${[...b]
    .map(
      (v, i) =>
        `<i class="${v === '1' ? 's0' : v === '2' ? 's1' : ''}${
          c.win && c.win !== 'd' && win.includes(i) ? ' win' : ''
        }${i === lastI && !c.win ? ' last' : ''}"></i>`,
    )
    .join('')}</div>`;
};

function status(c) {
  if (!c.b) return '還沒開始';
  if (c.win === 'd') return '平手！';
  if (c.win) return `${esc(sideName(c, Number(c.win)))} 贏了！`;
  const m = moverOf(c, c.turn || 0);
  const side = sides(c)[c.turn || 0];
  return `<span class="disc s${c.turn || 0}"></span> 輪到 ${esc(
    nameOf(m) || sideName(c, c.turn || 0),
  )}${side && side.k === 't' ? `（${esc(sideName(c, c.turn || 0))}）` : ''}`;
}

const myTurn = (c) => !!c.b && !c.win && !!moverOf(c, c.turn || 0) && moverOf(c, c.turn || 0) === myPid();
// 主持人可以代下；自己也下場玩的話，只能幫沒有手機的人下
const canDrop = (c) =>
  !!c.b &&
  !c.win &&
  (myTurn(c) || (role() === 'host' && (!hostPlays() || !(player(moverOf(c, c.turn || 0)) || {}).by)));

const helpText = (c) => {
  const m = moverOf(c, c.turn || 0);
  if (m && player(m).by) return `等 ${esc(nameOf(m))} 的手機下`;
  return m ? `${esc(nameOf(m))} 還沒選名字，你幫忙下` : '這邊沒有人，你幫忙下';
};

// 為什麼不能按：看這一局開始時定下來的打法，不看現在的設定
const why = (c) => {
  if (!c.b) return whyNot();
  const me = myPid();
  const isTeam = sides(c)[0].k === 't';
  const side = sides(c).find((x) => x.id === (isTeam ? teamOf(me) : me));
  if (!side) return me && (!isTeam || teamOf(me)) ? '' : whyNot();
  const { cap } = (isTeam && c.how === 'cap' && team(side.id)) || {};
  return cap && cap !== me && teamOf(cap) === side.id ? `這一場由小隊長${nameOf(cap)}按` : '';
};

// 選好的兩邊。沒選過就用上一局的；隊伍玩而且剛好兩隊就是這兩隊
function pair() {
  const isTeam = teamPlay();
  const ids = (isTeam ? teams() : players()).map((x) => x.id);
  const last = sides(st());
  return ['c4a', 'c4b'].map((k, i) => {
    const old = last[i] && last[i].k === (isTeam ? 't' : 'p') ? last[i].id : '';
    const id = [S.drafts[k], old, isTeam && ids.length === 2 ? ids[i] : ''].find((x) => ids.includes(x)) || '';
    S.drafts[k] = id;
    return id;
  });
}

const colBtns = (c, can) =>
  `<div class="c4cols">${Array.from(
    { length: W },
    (_, i) =>
      `<button class="btn" data-act="c4Drop" data-d="${i}" aria-label="第 ${i + 1} 行"${
        can && (c.b || '')[i] === '0' ? '' : ' disabled'
      }>${ICON.down}</button>`,
  ).join('')}</div>`;
// 規則只讓 who 那台下棋。輪到的人後來才選名字、換了小隊長或被刪掉時，主持人那台補寫，不然他按了沒反應
let synced = '';
function syncWho() {
  const c = st();
  if (role() !== 'host' || !c.b || c.win || !S.online || info().open === false) return;
  const by = (player(moverOf(c, c.turn || 0)) || {}).by || '';
  const k = `${c.t}:${c.b}:${by}`;
  if (by === (c.who || '') || k === synced) return;
  synced = k;
  write({ 'play/c4/who': by });
}
// 現在是哪一手。下棋時記住，寫進去前對一次，慢一步的就不算
const handOf = (c) => `${c.t}:${c.b}`;
let hand = { k: '', at: 0 };
let dropped = ''; // 這支手機剛下完的那一手

// 聲音不靠投影：沒電視時主持人手機也要出聲。剛進來的不補播
let lastSeen = null;
function listen(c) {
  const was = lastSeen;
  lastSeen = c.b || '';
  if (was === null || !c.b || c.b === was || (role() === 'tv' && !$focus.querySelector('.fc-c4'))) return;
  Sfx.play(c.win ? (c.win === 'd' ? 'bell' : 'fanfare') : 'tap');
}
APPS.c4 = {
  ...about,
  go: ['c4Start'], // 按了這些，電視就切到遊戲畫面
  art: '<rect x="18" y="26" width="84" height="56" rx="6"/><path class="dot" d="M39 30v48M60 30v48M81 30v48"/><circle class="fa" cx="29" cy="72" r="7"/><circle class="f2" cx="50" cy="72" r="7"/><circle class="fa" cx="50" cy="55" r="7"/><circle class="f2 drop" cx="71" cy="72" r="7"/><circle class="fa drop" style="--d:3" cx="92" cy="72" r="7"/><path class="a2 bob" d="M71 6v10m-5-5l5 5 5-5"/>',
  idle() {
    return !st().b || !!st().win;
  },
  next() {
    if (!this.idle()) return null;
    const [a, b] = pair();
    return {
      act: 'c4Start',
      label: st().b ? '再一局' : '開始',
      tip: !a || !b ? '先選誰對誰' : a === b ? '選兩個不同的' : '',
    };
  },
  result() {
    const c = st();
    if (!c.win || c.win === 'd') return null;
    const side = sides(c)[Number(c.win)];
    return side.k === 'p' ? { key: c.t, p: [side.id] } : { key: c.t, p: c.by ? [c.by] : [], t: [side.id] };
  },
  setupStays: true, // 每一局都要選誰對誰
  setup() {
    const v = pair();
    const opts = teamPlay() ? teams() : players();
    const pick = (k, label, now) =>
      `<select data-draft="${k}" aria-label="${label}"><option value="">${label}</option>${opts
        .map((x) => `<option value="${esc(x.id)}"${now === x.id ? ' selected' : ''}>${esc(x.n)}</option>`)
        .join('')}</select>`;
    return `<p class="sub">誰對誰</p><div class="grid2">${pick('c4a', '先手', v[0])}${pick('c4b', '後手', v[1])}</div>`;
  },
  more() {
    return APPS.c4.idle() ? '' : `<div class="acts">${askBtn('c4Stop', '這局不算', '確定不算')}</div>`;
  },
  host() {
    const c = st();
    if (!c.b) return '';
    const mine = myTurn(c);
    return `<p class="turn${mine ? ' me' : ''}" style="margin-top:var(--space-md)">${status(c)}</p>${
      c.win ? '' : `<p class="soft small" style="text-align:center">${mine ? '輪到你了！' : helpText(c)}</p>`
    }<div class="c4wrap">${boardHtml(c, c.win ? '' : colBtns(c, canDrop(c)))}</div>${APPS.c4.more()}`;
  },
  phone() {
    const c = st();
    const mine = myTurn(c);
    const can = canDrop(c);
    const note = mine ? '' : can ? helpText(c) : c.win ? '' : esc(why(c));
    const noteHtml = note ? `<p class="soft small" style="text-align:center">${note}</p>` : '';
    if (!c.b)
      return `<p class="soft" style="margin-top:var(--space-md)">${
        role() === 'host' ? '選誰對誰，再按「開始」' : '等主持人開局。'
      }</p>${noteHtml}`;
    return `<p class="turn${mine ? ' me' : ''}">${
      mine ? `<span class="disc s${c.turn || 0}"></span> 輪到你了！` : status(c)
    }</p>${noteHtml}<div class="c4wrap">${boardHtml(c, c.win ? '' : colBtns(c, can))}</div>`;
  },
  tv() {
    return '<div class="fc-page fc-c4"><p class="vs"></p><div class="c4box"></div><p class="turn"></p></div>';
  },
  update() {
    const page = $focus.querySelector('.fc-c4');
    if (!page) return;
    const c = st();
    const k = JSON.stringify([c.b, c.win, c.turn, c.rot, c.sides, S.room.teams || {}, S.room.players || {}]);
    if (page.dataset.k === k) return;
    page.dataset.k = k;
    page.querySelector('.vs').innerHTML = sides(c)
      .map((sd, i) => {
        const t = sd.k === 't' ? team(sd.id) : null;
        return `<span class="${t ? `chip tc${t.o}` : ''}${
          !c.win && (c.turn || 0) === i ? ' on' : ''
        }"><span class="disc s${i}"></span>${esc(sideName(c, i))}</span>`;
      })
      .join('<span>vs</span>');
    page.querySelector('.c4box').innerHTML = c.b ? boardHtml(c) : '';
    page.querySelector('.turn').innerHTML = status(c);
  },
  sound() {},
  // 棋子用兩邊自己的顏色：隊伍用隊色，人對人用紅黃
  onRoom() {
    if (handOf(st()) !== hand.k) hand = { k: handOf(st()), at: Date.now() };
    listen(st());
    syncWho();
    const TC = ['var(--color-crt-r)', 'var(--color-crt-b)', 'var(--color-crt-g)', 'var(--color-accent-2)'];
    const sds = sides(st());
    [0, 1].forEach((s) => {
      const sd = sds[s];
      const t = sd && sd.k === 't' ? team(sd.id) : null;
      document.documentElement.style.setProperty(
        `--c${s}`,
        t ? TC[t.o] : s ? 'var(--color-accent-2)' : 'var(--color-crt-r)',
      );
    });
  },
};

// 直接點棋盤的格子，等於按那一行上面的按鈕
document.addEventListener('click', (e) => {
  const cell = e.target.closest('.c4wrap .c4 i');
  if (!cell) return;
  const i = [...cell.parentNode.children].indexOf(cell) % 7;
  const btn = cell.closest('.c4wrap').querySelector(`[data-act=c4Drop][data-d="${i}"]:not(:disabled)`);
  if (btn) btn.click();
});

APP_ACT.c4Start = () => {
  const [a, b] = pair();
  const k = teamPlay() ? 't' : 'p';
  if (!a || !b) {
    toast('先選誰對誰');
    return false;
  }
  if (a === b) {
    toast('要選兩個不同的');
    return false;
  }
  const c = {
    sides: { 0: { k, id: a }, 1: { k, id: b } },
    how: capOnly() ? 'cap' : 'turn', // 開始那一刻定下來，中途不變
    b: '0'.repeat(42),
    turn: 0,
    rot: { 0: 0, 1: 0 },
    t: sNow(),
  };
  const m = moverOf(c, 0);
  c.who = (player(m) || {}).by || '';
  return write({ 'play/c4': c });
};

APP_ACT.c4Drop = async (d) => {
  const col = Number(d.d);
  const now = handOf(st()); // 按下時看到的那一手
  // 連點的第二下不算。對手剛下完就換我，馬上按可以
  if (Date.now() - hand.at < TWICE && (now === dropped || !myTurn(st()))) return false;
  if (!S.online || info().open === false) return write({}); // 讓它說為什麼不能存
  let gone = false; // 這一手已經被別人下了：安靜取消，所以不用 tx()，它沒寫成一律跳「沒存成功」
  const drop = (x) => {
    const c = x || {};
    gone = handOf(c) !== now;
    if (gone || !c.b || c.win) return undefined;
    const s = c.turn || 0;
    const mover = moverOf(c, s);
    if (!canDrop(c)) return undefined;
    let i = -1;
    for (let r = Hh - 1; r >= 0; r--)
      if (c.b[r * W + col] === '0') {
        i = r * W + col;
        break;
      }
    if (i < 0) return undefined;
    const b = c.b.slice(0, i) + (s ? '2' : '1') + c.b.slice(i + 1);
    const line = winLine(b, i);
    const rot = { 0: (c.rot || {})[0] || 0, 1: (c.rot || {})[1] || 0 };
    rot[s] += 1;
    const n = { ...c, b, last: i, rot, turn: 1 - s };
    if (line) {
      n.win = String(s);
      n.by = mover;
      n.line = line.join(',');
      n.who = '';
    } else if (!b.includes('0')) {
      n.win = 'd';
      n.who = '';
    } else {
      const m = moverOf(n, 1 - s);
      n.who = (player(m) || {}).by || '';
    }
    dropped = handOf(n);
    return n;
  };
  let late = false;
  const job = runTransaction(ref(db, `${base()}/play/c4`), drop)
    .then((r) => r.committed || gone)
    .catch((e) => {
      if (handOf(st()) !== now) return true; // 換人了，規則才不收
      console.error('c4 drop', e);
      return false;
    });
  job.then((ok) => {
    if (!ok) toast(late ? '剛才有一筆沒存成功' : '沒存成功，再試一次');
  });
  late = await Promise.race([job.then(() => false), sleep(4000).then(() => true)]);
  if (late) toast('網路慢，連上後會補存');
  return true;
};

sure.c4Stop = () => write({ 'play/c4': null }, '已取消');
