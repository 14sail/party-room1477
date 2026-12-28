// 四子棋：人對人，或隊對隊（隊內輪流，或只讓小隊長下）。輪到誰，誰的手機才能下
import {
  $focus,
  APPS,
  APP_ACT,
  S,
  Sfx,
  askBtn,
  curMode,
  fc,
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
  teams,
  tx,
  write,
} from '../../room/api.js';

import { esc, toast } from '../../shared/util.js';
import about from './info.js';
import { ICON } from '../../shared/icons.js';

const W = 7;
const Hh = 6;
const st = () => plays().c4 || {};
const sides = (c) => (c.sides ? [c.sides[0], c.sides[1]] : []);

function moverOf(c, s) {
  const side = sides(c)[s];
  if (!side) return '';
  if (side.k === 'p') return side.id;
  const t = team(side.id);
  const list = members(side.id);
  if (c.how === 'cap' && t && t.cap) return t.cap;
  return list.length ? list[((c.rot || [0, 0])[s] || 0) % list.length].id : '';
}

const sideName = (c, s) => {
  const side = sides(c)[s];
  return !side ? '' : side.k === 'p' ? nameOf(side.id) : teamName(side.id);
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
  )}${side && side.k === 't' ? `（${esc(teamName(side.id))}）` : ''}`;
}

const myTurn = (c) => !!c.b && !c.win && moverOf(c, c.turn || 0) && moverOf(c, c.turn || 0) === myPid();

const colBtns = (c, can) =>
  `<div class="c4cols">${Array.from(
    { length: W },
    (_, i) =>
      `<button class="btn" data-act="c4Drop" data-d="${i}" aria-label="第 ${i + 1} 行"${
        can && (c.b || '')[i] === '0' ? '' : ' disabled'
      }>${ICON.down}</button>`,
  ).join('')}</div>`;
let lastSeen = null;
APPS.c4 = {
  ...about,
  art: '<rect x="18" y="26" width="84" height="56" rx="6"/><path class="dot" d="M39 30v48M60 30v48M81 30v48"/><circle class="fa" cx="29" cy="72" r="7"/><circle class="f2" cx="50" cy="72" r="7"/><circle class="fa" cx="50" cy="55" r="7"/><circle class="f2 drop" cx="71" cy="72" r="7"/><circle class="fa drop" style="--d:3" cx="92" cy="72" r="7"/><path class="a2 bob" d="M71 6v10m-5-5l5 5 5-5"/>',
  host(mode) {
    const c = st();
    const s0 = S.drafts.c4a;
    const s1 = S.drafts.c4b;
    const isTeam = mode === 'team';
    let h = '';
    if (isTeam && teams().length < 2)
      return '<p class="banner info" style="margin-top:var(--space-md)">要先分隊（設定 → 隊伍）。</p>';
    const opts = isTeam ? teams().map((t) => [t.id, t.n]) : players().map((p) => [p.id, p.n]);
    const pick = (k, v) =>
      `<select data-draft="${k}" aria-label="${k === 'c4a' ? '先手' : '後手'}"><option value="">${
        k === 'c4a' ? '先手' : '後手'
      }</option>${opts
        .map(([id, n]) => `<option value="${esc(id)}"${v === id ? ' selected' : ''}>${esc(n)}</option>`)
        .join('')}</select>`;
    if (!c.b || c.win) {
      h += `<p class="sub">誰對誰</p><div class="grid2">${pick('c4a', s0)}${pick('c4b', s1)}</div>`;
      if (isTeam)
        h += `<p class="sub">誰來下</p><div class="seg"><button class="btn sm" data-act="c4How" data-d="turn" aria-pressed="${
          S.drafts.c4how !== 'cap'
        }">隊員輪流</button><button class="btn sm" data-act="c4How" data-d="cap" aria-pressed="${
          S.drafts.c4how === 'cap'
        }">只讓小隊長</button></div>`;
      h += `<div class="acts"><button class="btn go big-go" data-act="c4Start">${
        c.win ? '再一局' : '開始'
      }</button></div>`;
    }
    if (c.b) {
      h += `<p class="turn" style="margin-top:var(--space-md)">${status(c)}</p>`;
      const m = moverOf(c, c.turn || 0);
      if (!c.win)
        h += `<p class="soft small" style="text-align:center">${
          m && player(m) && player(m).by
            ? `等 ${esc(nameOf(m))} 的手機下`
            : m
              ? `${esc(nameOf(m))} 還沒選名字，你幫忙下`
              : '這邊沒有人，你幫忙下'
        }</p>`;
      h += `<div class="c4wrap">${boardHtml(c, c.win ? '' : colBtns(c, true))}</div>`;
      if (!c.win) h += `<div class="acts">${askBtn('c4Stop', '這局不算', '確定不算')}</div>`;
    }
    return h;
  },
  phone() {
    const c = st();
    if (!c.b) return '<p class="soft" style="margin-top:var(--space-md)">等主持人開局。</p>';
    const mine = myTurn(c);
    return `<p class="turn${mine ? ' me' : ''}">${
      mine ? `<span class="disc s${c.turn || 0}"></span> 輪到你了！` : status(c)
    }</p><div class="c4wrap">${boardHtml(c, c.win ? '' : colBtns(c, mine))}</div>`;
  },
  tv() {
    lastSeen = null;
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
    if (lastSeen !== null && c.b !== lastSeen) Sfx.play(c.win ? (c.win === 'd' ? 'bell' : 'fanfare') : 'tap');
    lastSeen = c.b || '';
  },
  sound() {},
  // 棋子用兩邊自己的顏色：隊伍用隊色，人對人用紅黃
  onRoom() {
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

APP_ACT.c4How = (d) => {
  S.drafts.c4how = d.d;
};

APP_ACT.c4Start = () => {
  const a = S.drafts.c4a;
  const b = S.drafts.c4b;
  const mode = curMode();
  const k = mode === 'team' ? 't' : 'p';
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
    how: k === 't' && S.drafts.c4how === 'cap' ? 'cap' : 'turn',
    b: '0'.repeat(42),
    turn: 0,
    rot: { 0: 0, 1: 0 },
    t: sNow(),
  };
  if (c.how === 'cap' && (!team(a).cap || !team(b).cap)) {
    toast('兩隊都要先指定小隊長');
    return false;
  }
  const m = moverOf(c, 0);
  c.who = (player(m) || {}).by || '';
  return write({
    'play/c4': c,
    focus: fc() && (fc().p === 'game' || fc().p === 'intro') ? { ...fc(), p: 'game', t: Date.now(), pull: true } : fc(),
  });
};

APP_ACT.c4Drop = (d) => {
  const col = Number(d.d);
  return tx('play/c4', (c) => {
    if (!c.b || c.win) return undefined;
    const s = c.turn || 0;
    const mover = moverOf(c, s);
    if (role() !== 'host' && mover !== myPid()) return undefined;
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
      n.line = line.join(',');
      n.who = '';
    } else if (!b.includes('0')) {
      n.win = 'd';
      n.who = '';
    } else {
      const m = moverOf(n, 1 - s);
      n.who = (player(m) || {}).by || '';
    }
    return n;
  });
};

sure.c4Stop = () => write({ 'play/c4': null }, '已取消');
