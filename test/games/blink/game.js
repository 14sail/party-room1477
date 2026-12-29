// 千萬別眨眼：先亮出黃金在哪個碗，蓋起來一直換位置，停了再選碗、掀開。換法在 mix.js。
// 有電視只在電視上播；沒電視每支手機自己播。位置只看伺服器時間，中途進來、切走再回來都接得上
import { serverTimestamp } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  APP_INPUT,
  S,
  Sfx,
  askBtn,
  calm,
  canPeek,
  capOnly,
  face,
  hostPlays,
  info,
  members,
  myPid,
  nameOf,
  player,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sideName,
  sideOf,
  sure,
  team,
  teamPlay,
  teams,
  whilePlaying,
  whyNot,
  write,
} from '../../room/api.js';

import about from './info.js';
import { BOWLS, SPEED, levels, mix, stepAt, timesFor, where } from './mix.js';
import { esc, fit, toast } from '../../shared/util.js';
import { ICON, icon } from '../../shared/icons.js';

const st = () => plays().blink || {};

// 時間（毫秒）
const LEAD = 1000; // 按開始到亮出黃金：等電視切過來
const SHOW = 2600; // 亮黃金到蓋好
const REST = 300; // 停下來到可以選
const LAG = 200; // 畫面比資料庫晚一點開放，手機時鐘差一點也不會被規則擋
const TAIL = 500; // 資料庫比畫面晚一點截止：最後一刻點的，網路慢一點也算數
const HOLD = 1200; // 按掀開到真的掀起來
const MISS = 1800; // 一起選都沒人對，隔多久掀黃金

const DIFF = { easy: '普通', hard: '困難', mad: '瘋狂' };
const RAMP = { more: '碗更多', fast: '換更快', many: '換更久' };
const ANS = { all: '一起選', turn: '輪流', rush: '搶答' };
const LIMIT = { 0: '不限時', 5: '5 秒', 10: '10 秒', 20: '20 秒' };
const PACE = ['慢', '普通', '快', '很快', '瘋狂'];
const MAX_LV = 10;

// 主持人的設定。開始那一刻複製一份到 run，玩的時候只看 run
const cfg = () => ({
  d: 'easy',
  n: 5,
  more: true,
  fast: true,
  many: true,
  cus: false,
  trick: true,
  ans: 'all',
  len: 0,
  ...st().cf,
});

let planned = {};
function plan(m) {
  const k = JSON.stringify([m.seed, m.lv, m.run]);
  if (planned.k !== k) planned = { k, p: mix(m.seed, m.lv, levels(m.run)[m.lv - 1], m.run.trick) };
  return planned.p;
}

// ---- 誰選了什麼 ----

// 這一關掀過的每一次：[{ s 哪一邊, b 哪個碗, p 選它的人 }]。掀開那一刻就記下來，之後有人換隊、被刪掉也不變
const shotOf = (r) => Object.values((r && r.l) || {});
const past = (m) =>
  Object.entries(m.rv || {})
    .filter(([q]) => q !== m.q)
    .flatMap(([, r]) => shotOf(r));
const nowShot = (m) => shotOf((m.rv || {})[m.q]);
const outSides = (m) => past(m).map((x) => x.s);
const usedBowls = (m) =>
  past(m)
    .map((x) => x.b)
    .filter((b) => b !== undefined);

const mayPress = (pid) => {
  const s = sideOf(pid);
  return s && (!teamPlay() || !capOnly() || team(s).cap === pid) ? s : '';
};
// 能用手機按的人
const pressers = () => players().filter((p) => p.by && mayPress(p.id));

// 搶到的人：最早按的。猜錯過的那一邊不算
function holder(m) {
  const out = outSides(m);
  return Object.entries((m.buzz || {})[m.q] || {})
    .map(([u, b]) => ({ u, p: b.p, at: b.at, s: mayPress(b.p) }))
    .filter((b) => b.s && typeof b.at === 'number' && !out.includes(b.s))
    .sort((a, b) => a.at - b.at || (a.u < b.u ? -1 : 1))[0];
}

// 現在算數的選擇，一人一個，先選的在前
function votes(m) {
  const { c } = plan(m);
  const hold = m.rush && holder(m);
  const used = usedBowls(m);
  const last = {};
  Object.entries((m.pick || {})[m.q] || {})
    .map(([u, v]) => ({ ...v, u }))
    .concat(m.run.ans === 'turn' && (m.hp || {})[m.q] ? { ...m.hp[m.q], u: '' } : [])
    .map((v) => ({ ...v, s: mayPress(v.p) }))
    .filter(
      (v) =>
        v.s &&
        typeof v.at === 'number' &&
        v.b < c &&
        !used.includes(v.b) &&
        (m.run.ans !== 'turn' || v.s === m.tu) &&
        (!m.rush || (hold && v.u === hold.u)),
    )
    .sort((a, b) => a.at - b.at)
    .forEach((v) => {
      last[v.p] = v;
    });
  return Object.values(last).sort((a, b) => a.at - b.at);
}

// 每一邊的答案：最多人選的碗，同票看哪個碗先被選
function answers(m) {
  const by = {};
  votes(m).forEach((v) => {
    const l = (by[v.s] = by[v.s] || []);
    const x = l.find((y) => y.b === v.b);
    if (x) x.p.push(v.p);
    else l.push({ s: v.s, b: v.b, p: [v.p] });
  });
  return Object.values(by).map((l) => {
    const top = l.reduce((a, b) => (b.p.length > a.p.length ? b : a));
    return { ...top, p: top.p.join() };
  });
}

const winners = (m) => nowShot(m).filter((x) => x.b === plan(m).end);

// 輪流的順序：每個人，或每個有人的隊
const line = () => (teamPlay() ? teams().filter((t) => members(t.id).length) : players()).map((x) => x.id);
function nextTurn(m, out) {
  const l = line();
  const i = l.indexOf(m.tu);
  const from = i < 0 ? m.ti || 0 : i + 1; // 上一個被刪掉了：接著他原本的位置
  const k = l.map((_, j) => (from + j) % l.length).find((j) => !out.includes(l[j]));
  return k === undefined ? null : { tu: l[k], ti: k };
}

// 換下一個還有沒有人能猜；只剩一個碗也不用猜了
function canNext(m) {
  if (m.run.ans === 'all') return false;
  const h = m.rush && holder(m);
  const shot = nowShot(m);
  const out = outSides(m).concat(
    shot.map((x) => x.s),
    m.rush ? (h ? h.s : []) : m.tu || [],
  );
  const used = usedBowls(m).concat(shot.filter((x) => x.b !== undefined).map((x) => x.b));
  if (plan(m).c - new Set(used).size < 2) return false;
  return m.rush ? pressers().some((p) => !out.includes(sideOf(p.id))) : !!nextTurn(m, out);
}

// ---- 現在在做什麼 ----

// 選碗截止的時間；不限時是 0。搶答從搶到那一刻重新算
function dead(m) {
  if (!m.len) return 0;
  const h = m.rush && holder(m);
  return (h ? h.at + m.len : m.lim) - TAIL;
}

// none 還沒開始、pre 等電視、show 亮黃金、mix 換位置、buzz 等人搶、pick 選碗、late 時間到鎖住、
// lift 正要掀、wrong 猜錯等主持人決定、miss 都沒人對、end 黃金掀開了
function state(m) {
  if (!m.st || !m.run) return 'none';
  const t = sNow();
  if (t < m.st) return 'pre';
  if (t < m.st + SHOW) return 'show';
  if (t < m.op + LAG) return 'mix';
  if (m.gv) return 'end';
  const r = (m.rv || {})[m.q];
  if (r) {
    if (t < r.at + HOLD) return 'lift';
    if (winners(m).length) return 'end';
    if (m.run.ans !== 'all') return 'wrong';
    return t < r.at + HOLD + MISS ? 'miss' : 'end';
  }
  const end = dead(m);
  if (end && t >= end && !(m.rush && answers(m).length)) return 'late'; // 搶答選了就算，不再有時間到
  return m.rush && !holder(m) ? 'buzz' : 'pick';
}
const LIVE = ['pre', 'show', 'mix'];
const isLive = (s) => LIVE.includes(s);
const isIdle = (m) => {
  const s = state(m);
  return s === 'none' || (s === 'end' && m.lv >= m.run.n);
};

const left = (m, s) =>
  ['buzz', 'pick'].includes(s) && dead(m) && !(m.rush && answers(m).length)
    ? String(Math.max(1, Math.ceil((dead(m) - sNow()) / 1000)))
    : '';

// 輪到的那一邊沒有人有手機：主持人在自己手機幫忙點
const helping = (m, s) =>
  role() === 'host' &&
  s === 'pick' &&
  m.run.ans === 'turn' &&
  line().includes(m.tu) &&
  !pressers().some((p) => sideOf(p.id) === m.tu);

// 這支手機還能搶、能選，但還沒動：掀開、公布、換人之前要多問一次
const unanswered = (m, s) =>
  canBuzz(m, s) ? '你還沒搶，確定？' : canPick(m, s) && !((m.pick || {})[m.q] || {})[S.uid] && '你還沒選，確定？';

const canPick = (m, s) => {
  if (s !== 'pick' || whyNot()) return false;
  if (m.rush) return holder(m).u === S.uid && !answers(m).length;
  return m.run.ans === 'all' || sideOf(myPid()) === m.tu;
};

// ---- 畫面 ----

// 碗與碗底下的東西。黃金、碗底的小東西只有該露出時才放進 HTML
const cup = (mark = '') =>
  `<svg class="bl-cup" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path class="bl-foot" d="M37 3h26v10H37z"/><path class="bl-body" d="M8 52C8 26 26 10 50 10s42 16 42 42z"/><path class="bl-shine" d="M19 44c2-13 10-21 21-25"/><path class="bl-rim" d="M4 49h92v9H4z"/>${mark}</svg>`;
const OK = '<path class="bl-ok" d="M32 31l13 12 23-24"/>';
const PEEK =
  '<path class="bl-ingot" d="M24 28c6 3 10 4 15 4 2-11 20-11 22 0 5 0 9-1 15-4-1 11-9 17-26 17S25 39 24 28z"/>';
const under = (cls, h) => `<svg class="bl-under ${cls}" viewBox="0 28 100 64" aria-hidden="true">${h}</svg>`;
const GOLD = under(
  'bl-gold',
  '<path class="bl-lump" d="M8 62c9 5 16 6 24 6 3-17 33-17 36 0 8 0 15-1 24-6-2 18-14 28-42 28S10 80 8 62z"/><path class="bl-glint" d="M20 40l5 7M50 32v9M80 40l-5 7"/>',
);
// 空碗底下：睡著的貓、灰塵球、魚骨頭
const JUNK = [
  '<path d="M26 90c-6-32 14-42 34-42 24 0 34 18 30 42z"/><path d="M8 88c-5-10-4-19 1-25l-1-13 12 7h13l12-7-1 13c5 6 6 15 1 25z"/><path class="ln" d="M14 72q5 5 9 0M30 72q5 5 9 0M24 79l3 2 3-2M58 90c14 0 22-3 24-13"/><path class="zz" d="M58 32h9l-9 9h9M76 29h7l-7 7h7"/>',
  '<path d="M50 34l6 8 10-6 1 10 12-1-4 11 13 4-10 8 9 9-13 2 1 8-50 2 2-9-14-3 10-8-11-9 13-3-3-11 11 2 2-11 9 6z"/><path class="ln" d="M38 60v7M60 60v7M42 77q7-6 14 0"/>',
  '<path d="M6 66c6-14 16-20 28-20v40C22 86 12 80 6 66z"/><path d="M78 66l16-16v32z"/><path class="ln" d="M17 58l7 7M24 58l-7 7"/><path class="zz" d="M34 66h46M46 50v32M58 53v26M69 57v18"/>',
];
const junk = (m, i) => under('bl-junk', JUNK[(m.seed + m.lv + i) % JUNK.length]);
const CROSS =
  '<svg class="bl-x" viewBox="0 0 100 100" role="img" aria-label="叉"><path d="M20 20l60 60M80 20L20 80"/></svg>';

const joinN = (list, max = 3) =>
  list.length > max ? `${list.slice(0, max).join('、')} 等 ${list.length} 個` : list.join('、');
const names = (shots) => joinN(shots.map((x) => sideName(x.s)).filter(Boolean), 4);
const css = ([x, y, size], up = 0) =>
  `translate(${(x * 100).toFixed(2)}%,${((y - up * 0.38) * 100).toFixed(2)}%) scale(${size.toFixed(3)})`;

// 換位置時每個碗在哪。繞出最上排、最下排的弧線壓扁一點，才不會被電視上下的色條切到
const spotsAt = (p, t) =>
  where(p, t).map(([x, y, ...rest]) => {
    const edge = Math.min(p.h - 1, Math.max(0, y));
    return [x, edge + (y - edge) * 0.6, ...rest];
  });

// 亮黃金時那個碗掀多高（0–1）
const liftAt = (t) => Math.max(0, Math.min(1, t / 350, (SHOW - 300 - t) / 500));

// 碗。live 是正在亮黃金或換位置，由 paint() 接著動；其他時候照停下來的位置排，黃金只有該露出時才放進 HTML
function board(m, s, { act = '', mine = null, near = null, peek = false } = {}) {
  const p = plan(m);
  const wrap = (cls, h) =>
    `<div class="bl-board ${cls}" data-k="${m.seed}:${m.lv}" style="--w:${p.w};--h:${p.h}">${h}</div>`;
  if (isLive(s)) {
    const t = sNow() - m.st;
    return wrap(
      'bl-live',
      (s === 'show' ? `<div class="bl-spot" style="transform:${css([...p.spots[p.gold], 1])}">${GOLD}</div>` : '') +
        spotsAt(p, t - SHOW)
          .map(
            (at, i) =>
              `<div class="bl-bowl${peek && i === p.gold ? ' peek' : ''}" style="transform:${css(
                at,
                i === p.gold ? liftAt(t) : 0,
              )};z-index:${at[3]}">${cup(peek && i === p.gold ? PEEK : '')}</div>`,
          )
          .join(''),
    );
  }
  const open = ['wrong', 'miss', 'end'].includes(s);
  const shown = past(m).concat(['lift', 'wrong', 'miss', 'end'].includes(s) ? nowShot(m) : []);
  const used = usedBowls(m);
  // 只有一個人（或一隊）在選時，大家都看得到他選哪個；一起選就不說，免得跟著選
  const sel = m.run.ans !== 'all' && ['pick', 'late'].includes(s) ? answers(m).map((a) => a.b) : [];
  // 都沒人對才掀黃金時，前面掀過的空碗不要再演一次
  const again = s === 'end' && !winners(m).length;
  return wrap(
    s === 'late' ? 'bl-late' : '',
    p.spots
      .map(([x, y], i) => {
        const who = shown.filter((k) => k.b === i);
        const old = used.includes(i);
        const up = old || (open && who.length > 0) || (s === 'end' && i === p.end);
        const cls = [
          'bl-bowl',
          up ? 'open' : '',
          up && !old && (i === p.end || !again) ? 'new' : '',
          old ? 'old' : '',
          s === 'lift' && who.length && !old ? 'shake' : '',
          mine === i ? (saving === m.q ? 'wait' : 'on') : '',
          near === i && mine !== i ? 'near' : '',
          sel.includes(i) ? 'sel' : '',
          peek && i === p.end ? 'peek' : '',
        ].filter(Boolean);
        const style = `style="transform:${css([x, y, 1])}"`;
        const inner =
          (!up ? '' : i !== p.end ? junk(m, i) : s === 'end' ? GOLD : '') +
          cup((peek && i === p.end && !up ? PEEK : '') + (cls.includes('on') || cls.includes('sel') ? OK : '')) +
          (cls.includes('near') ? '<span class="bl-mate">隊</span>' : '') +
          whoHtml(who.map((k) => k.s));
        return act && !old
          ? `<button class="${cls.join(' ')}" ${style} data-act="${act}" data-d="${i}" aria-pressed="${
              mine === i
            }" aria-label="第 ${y + 1} 排第 ${p.spots.filter((k) => k[1] === y && k[0] <= x).length} 個碗">${inner}</button>`
          : `<div class="${cls.join(' ')}" ${style}>${inner}</div>`;
      })
      .join(''),
  );
}

// 誰選了這個碗，寫在碗上。名字放不下就只放隊伍形狀或形象（猜對的人上面那句話有全名）
function whoHtml(ids) {
  const list = ids.map((id) => ({ id, t: team(id), n: sideName(id) || '' })).filter((x) => x.n);
  if (!list.length) return '';
  const cls = (x) => `bl-tag${x.t ? ` tc${x.t.o}` : ''}`;
  if (list.length === 1 || (list.length === 2 && list.every((x) => fit(x.n) <= 4))) {
    const len = Math.max(...list.map((x) => Number(fit(x.n)) + (x.t ? 1.2 : 0)));
    return `<span class="bl-who" style="--per:${Math.min(list[0].t ? 6 : 5, Math.max(2, len)) + 0.4}">${list
      .map((x) => `<span class="${cls(x)}">${x.t ? shape(x.t.o) : ''}${esc(x.n)}</span>`)
      .join('')}</span>`;
  }
  const show = list.length > 6 ? 5 : list.length;
  return `<span class="bl-who many">${list
    .slice(0, show)
    .map((x) => `<span class="${cls(x)}" role="img" aria-label="${esc(x.n)}">${x.t ? shape(x.t.o) : face(x.id)}</span>`)
    .join('')}${list.length > show ? `<span class="bl-tag">+${list.length - show}</span>` : ''}</span>`;
}

// 這個階段演多久了：手機常常整頁重畫，動畫要接著演，不能從頭來
let stage = {};
function since(m, s) {
  const k = `${m.seed}:${m.q}:${s}`;
  if (stage.k !== k) stage = { k, at: Date.now() };
  return `--t:${stage.at - Date.now()}ms`;
}

const wrongHtml = `<p class="bl-verdict no">${CROSS}<span>答錯囉</span></p>`;

// 現在的一句話（電視、主持人、旁邊看的人共用）
function say(m, s) {
  if (s === 'wrong' || s === 'miss') return wrongHtml;
  const line1 = (t, cls = '') => `<p class="bl-say${cls}" style="--fit:${fit(t)}">${esc(t)}</p>`;
  if (s === 'end') {
    const w = m.gv ? [] : winners(m);
    const t = `${names(w)} 猜對了！`;
    return w.length ? `<p class="bl-verdict yes" style="--fit:${fit(t)}">${esc(t)}</p>` : line1('黃金在這裡');
  }
  if (s === 'pre') return line1('準備');
  if (s === 'show') return line1('記住黃金在哪');
  if (s === 'mix') return line1('別眨眼！');
  if (s === 'lift') return line1('掀開');
  const h = m.rush && holder(m);
  const who = m.rush ? h && nameOf(h.p) : m.run.ans === 'turn' ? sideName(m.tu) : '';
  if (who && answers(m).length) return line1(`${who} 選好了`);
  if (s === 'late') return line1('時間到', ' late');
  if (s === 'buzz') return line1('搶答！');
  if (m.rush) return line1(`${who} 搶到了`);
  return line1(m.run.ans === 'all' ? '選一個碗' : who ? `輪到 ${who}` : '這個人不在了');
}

const count = (m) => {
  const v = votes(m);
  return pressers().filter((p) => v.some((x) => x.p === p.id)).length;
};
const hurry = (v) => (v && Number(v) <= 3 ? ' hurry' : '');
const topHtml = (m, s) =>
  `<span>第 ${m.lv} / ${m.run.n} 關</span>${
    m.run.ans === 'all' && ['pick', 'late'].includes(s)
      ? `<span class="bl-count">${count(m)} / ${pressers().length} 人選了</span>`
      : ''
  }${left(m, s) ? `<span class="bl-left${hurry(left(m, s))}">${left(m, s)}</span>` : ''}`;
const head = (m, s) => `<p class="bl-top">${topHtml(m, s)}</p>`;
const tvOnly = `<div class="bl-watch">${icon('tv', 72)}<p class="bl-say">看電視</p></div>`;

let saving = ''; // 正在存選碗的那一次（q）：存好之前不能顯示成選好了

const buzzed = (m) => (m.buzz || {})[m.q] || {};
const canBuzz = (m, s) => s === 'buzz' && !whyNot() && !buzzed(m)[S.uid] && !outSides(m).includes(sideOf(myPid()));

// 我這支手機上的那句話
function mySay(m, s) {
  const side = sideOf(myPid());
  if (['wrong', 'miss', 'end'].includes(s) && !m.gv) {
    const x = nowShot(m).find((k) => k.s === side);
    if (x && x.b === plan(m).end) return `<p class="bl-verdict yes">${teamPlay() ? '你的隊' : ''}猜對了！</p>`;
    if (x && s !== 'wrong') return wrongHtml + (s === 'end' && winners(m).length ? say(m, s) : '');
    return say(m, s);
  }
  if (canPick(m, s)) {
    if (saving === m.q) return '<p class="bl-say">傳送中</p>';
    const done = ((m.pick || {})[m.q] || {})[S.uid];
    if (done) return '<p class="bl-say">選好了，掀開前可以改</p>';
    if (m.run.ans === 'all') return '<p class="bl-say">選一個碗</p>';
    return `<p class="bl-say me">${m.rush ? '你搶到了，快選！' : teamPlay() ? '輪到你的隊，選一個' : '輪到你，選一個'}</p>`;
  }
  return say(m, s);
}

// 手機上的碗；help 是主持人幫沒有手機的人點
function phoneBoard(m, s, peek) {
  const help = helping(m, s);
  const can = canPick(m, s);
  const q = (help ? m.hp : (m.pick || {})[m.q]) || {};
  const own = q[help ? m.q : S.uid];
  const mine = help || myPid() ? own : null;
  const a = answers(m).find((x) => x.s === sideOf(myPid()));
  return (
    (help ? `<p class="soft bl-help">${esc(sideName(m.tu))} 沒有手機，你幫忙點</p>` : '') +
    board(m, s, {
      act: help ? 'blHelp' : can ? 'blPick' : '',
      mine: mine && ['pick', 'late', 'buzz'].includes(s) && !usedBowls(m).includes(mine.b) ? mine.b : null,
      near: a && teamPlay() && ['pick', 'late'].includes(s) ? a.b : null, // 我的隊現在的答案
      peek,
    })
  );
}

// ---- 設定 ----

const seg = (key, now, list, more = '') =>
  `<div class="seg">${Object.entries(list)
    .map(
      ([v, t]) =>
        `<button class="btn sm" data-act="blSet" data-id="${key}" data-d="${v}" aria-pressed="${
          String(now) === v
        }">${t}</button>`,
    )
    .join('')}${more}</div>`;
const flag = (key, now, t) =>
  `<button class="btn sm" data-act="blFlag" data-id="${key}" aria-pressed="${!!now}">${t}</button>`;

function customHtml(c) {
  const sel = (i, f, now, list, label) =>
    `<select data-app="blink" data-i="${i}" data-f="${f}" aria-label="第 ${i + 1} 關${label}">${list
      .map(([v, t]) => `<option value="${v}"${v === now ? ' selected' : ''}>${t}</option>`)
      .join('')}</select>`;
  const bowls = Array.from({ length: BOWLS[1] - BOWLS[0] + 1 }, (_, i) => [i + BOWLS[0], `${i + BOWLS[0]} 碗`]);
  return `<ol class="bl-levels">${levels(c)
    .map(
      (l, i) =>
        `<li><b>${i + 1}</b>${sel(i, 'c', l.c, bowls, '碗數')}${sel(
          i,
          'ms',
          l.ms,
          SPEED.map((v, k) => [v, PACE[k]]),
          '速度',
        )}${sel(
          i,
          'n',
          l.n,
          timesFor(l.ms).map((v) => [v, `${v} 次`]),
          '次數',
        )}</li>`,
    )
    .join('')}</ol>`;
}

function setupHtml() {
  const c = cfg();
  const step = (d, ic, label, off) =>
    `<button class="btn sm" data-act="blLevels" data-d="${d}" aria-label="${label}"${off ? ' disabled' : ''}>${ic}</button>`;
  const row = (label, h) => `<p>${label}</p>${h}`;
  const flags = (h) => `<div class="seg">${h}</div>`;
  const cus = flag('cus', c.cus, c.cus ? '自訂每關' : '自訂');
  return `<div class="bl-set">${row(
    '幾關',
    `<div class="bl-step">${step(-1, ICON.down, '少一關', c.n <= 1)}<b>${c.n}</b>${step(
      1,
      ICON.up,
      '多一關',
      c.n >= MAX_LV,
    )}</div>`,
  )}${row('難度', c.cus ? flags(cus) : seg('d', c.d, DIFF, cus))}${c.cus ? customHtml(c) : ''}${
    c.cus
      ? ''
      : row(
          '越後面',
          flags(
            Object.entries(RAMP)
              .map(([k, t]) => flag(k, c[k], t))
              .join(''),
          ),
        )
  }${row('搗蛋', flags(flag('trick', c.trick, c.trick ? '開' : '關')))}${row('回答', seg('ans', c.ans, ANS))}${row(
    '限時',
    seg('len', c.len, LIMIT),
  )}</div>`;
}

// 主持人的下一步
function nextStep(m, s) {
  const hold = unanswered(m, s);
  const wait = (label, alt) => ({ act: 'blOpen', label, disabled: true, alt });
  const give = { act: 'blGive', label: '公布', hold };
  if (s === 'none') return { act: 'blStart', label: '開始' };
  if (s === 'end') return m.lv < m.run.n ? { act: 'blLevel', label: '下一關' } : { act: 'blStart', label: '再玩一次' };
  if (isLive(s)) return wait(s === 'mix' ? '換位置中' : '記住黃金');
  if (s === 'lift' || s === 'miss') return wait('掀開中');
  if (s !== 'wrong' && answers(m).length) return { act: 'blOpen', label: '掀開', hold };
  const other = canNext(m) && { act: 'blNext', label: '換下一個', hold };
  if (s === 'buzz') return canNext(m) ? wait('等人搶答', give) : give;
  const gone = m.run.ans === 'turn' && !line().includes(m.tu); // 輪到的人被刪了
  if (s === 'pick' && !gone) return wait('等人選', other || give);
  // 猜錯、時間到、輪到的人不在。搶答從頭到尾沒有人搶就只能公布
  return other && !(m.rush && s === 'late' && !Object.keys(buzzed(m)).length) ? { ...other, alt: give } : give;
}

// 問號第一行：還有人沒選，或這支手機自己要先做的
function nextTip(m, s) {
  const say = {
    pre: '準備，看好黃金',
    show: '記住黃金在哪',
    mix: '盯住黃金，別眨眼',
    lift: '看誰猜對',
    miss: '看黃金在哪',
  };
  if (say[s]) return say[s];
  if (hostPlays() && canBuzz(m, s)) return '看出來就按「搶答」';
  if (s === 'buzz') return '等人搶答';
  if (s !== 'pick') return '';
  if (helping(m, s) && !answers(m).length) return '幫他選一個碗';
  if (hostPlays() && unanswered(m, s)) return '先選一個碗';
  const h = m.rush && holder(m);
  const did = votes(m).map((v) => v.p);
  const left = pressers().filter(
    (p) => !did.includes(p.id) && (h ? h.p === p.id : m.run.ans === 'all' || sideOf(p.id) === m.tu),
  );
  if (!left.length || (h && answers(m).length)) return '';
  return m.run.ans === 'all' || answers(m).length ? '等大家選好，再掀開' : h ? '等搶到的人選' : '等輪到的人選';
}

let html = ''; // 電視現在的內容：沒變就不重畫

APPS.blink = {
  ...about,
  go: ['blStart', 'blLevel'], // 按了這些，電視就切到遊戲畫面
  keep: ['cf'], // 主持人的設定，重開一局也留著
  art: `${[0, 1, 2]
    .map(
      (i) =>
        `<g class="bob" style="--d:${i * 2}"><path${i === 1 ? ' class="a2"' : ''} d="M${8 + i * 37} 66c0-20 6-30 15-30s15 10 15 30zM${
          19 + i * 37
        } 36v-5h8v5"/></g>`,
    )
    .join(
      '',
    )}<path class="f2 blink" d="M46 74c5 3 8 3 10 3 1-5 7-5 8 0 2 0 5 0 10-3-1 7-5 10-14 10s-13-3-14-10z"/><path class="ac blink" style="--d:2" d="M24 18q36-20 72 0M89 12l7 6-9 3"/>`,
  next() {
    const m = st();
    const s = state(m);
    return { ...nextStep(m, s), tip: nextTip(m, s) };
  },
  idle() {
    return isIdle(st());
  },
  setup: setupHtml,
  result() {
    const m = st();
    const s = state(m);
    if (s !== 'end' && s !== 'miss') return null;
    const w = m.gv ? [] : winners(m);
    const t = w.map((x) => x.s).filter(team);
    return {
      key: `${m.seed}:${m.lv}`,
      p: w.flatMap((x) => String(x.p || '').split(',')).filter(player),
      ...(t.length ? { t } : {}),
    };
  },
  more() {
    return isIdle(st()) ? '' : `<div class="acts">${askBtn('blStop', '這局不算', '確定不算')}</div>`;
  },
  host() {
    const m = st();
    const s = state(m);
    if (s === 'none') return '';
    const peek = canPeek();
    return `<div class="bl" style="${since(m, s)}">${head(m, s)}${
      isLive(s) && info().tv && !peek ? tvOnly : say(m, s) + phoneBoard(m, s, peek)
    }</div>${APPS.blink.more()}`;
  },
  phone() {
    const m = st();
    const s = state(m);
    const why = whyNot();
    if (s === 'none')
      return `<p class="soft" style="margin-top:var(--space-md)">${esc(
        why || (hostPlays() ? '選好就按「開始」' : '等主持人開始。'),
      )}</p>`;
    if (isLive(s) && info().tv) return `<div class="bl">${head(m, s)}${tvOnly}</div>`;
    const out = m.run.ans !== 'all' && outSides(m).includes(sideOf(myPid()));
    const note = ['pick', 'buzz'].includes(s) ? why || (out ? '這關不能再猜' : '') : '';
    const talk = canBuzz(m, s) ? '<button class="btn go bl-buzz" data-act="blBuzz">搶答</button>' : mySay(m, s);
    // 搶答：按鈕和搶到之後的話一樣高，碗才不會跑到手指底下
    return `<div class="bl" style="${since(m, s)}">${head(m, s)}${
      m.rush && !isLive(s) ? `<div class="bl-slot">${talk}</div>` : talk
    }${note ? `<p class="soft bl-help">${esc(note)}</p>` : ''}${phoneBoard(m, s, false)}</div>`;
  },
  tv() {
    html = '';
    return '<div class="fc-page fc-bl"><p class="bl-top"></p><div class="bl-main"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.fc-bl');
    if (!page) return;
    const m = st();
    const s = state(m);
    const top = s === 'none' ? '' : topHtml(m, s);
    const $top = page.querySelector('.bl-top');
    if ($top.innerHTML !== top) $top.innerHTML = top;
    // 正在動的時候位置一直變，只看換了哪一段；其他時候內容一樣就不重畫
    const key = isLive(s) ? `${s}:${m.seed}:${m.lv}` : '';
    if (key && key === html) return;
    const h = s === 'none' ? '<p class="bl-say">等主持人開始</p>' : say(m, s) + board(m, s);
    if (h === html) return;
    html = key || h;
    page.querySelector('.bl-main').innerHTML = h;
    wake();
  },
};

// ---- 換位置的動畫：只改 transform；畫面上沒有正在動的碗就自己停 ----

let raf = 0;
let step = -1;
let whooshAt = 0;
function paint() {
  raf = 0;
  const m = st();
  const list = document.querySelectorAll(`.bl-live[data-k="${m.seed}:${m.lv}"]`);
  if (!list.length || !isLive(state(m))) return;
  const p = plan(m);
  const t = sNow() - m.st;
  const pos = spotsAt(p, t - SHOW);
  const up = liftAt(t);
  list.forEach((b) => {
    // 手指按著時不重畫，亮過的黃金要自己收掉，不然會留在原地騙人
    const gold = b.querySelector('.bl-spot');
    if (gold && t >= SHOW) gold.remove();
    b.querySelectorAll('.bl-bowl').forEach((el, i) => {
      el.style.transform = css(pos[i], i === p.gold ? up : 0);
      el.style.zIndex = pos[i][3];
      if (!calm.matches) el.firstChild.style.transform = `rotate(${((pos[i][2] - 1) * 110).toFixed(1)}deg)`; // 繞過去時歪一下
    });
  });
  // 咻：每換一次一聲；換很快時最多 0.12 秒一聲，也小聲一點，才不會疊到爆音
  const i = stepAt(p, t - SHOW);
  if (i !== step && i >= 0 && Date.now() - whooshAt >= 120) {
    whooshAt = Date.now();
    Sfx.play('whoosh', p.steps[i].ms < 200 ? 0.3 : 0.6);
  }
  step = i;
  raf = window.requestAnimationFrame(paint);
}
function wake() {
  if (!raf) raf = window.requestAnimationFrame(paint);
}

// ---- 聲音：跟著階段走，切到一半才進來的不補播 ----

let heard = null;
function listen(m, s) {
  if (s === 'none') {
    heard = null; // 取消或結束了，下一局不要接著上一局的聲音
    return;
  }
  const r = (m.rv || {})[m.q];
  const now = {
    s,
    q: `${m.seed}:${m.q}`,
    n: s === 'pick' ? count(m) : 0,
    left: left(m, s),
    beat: s === 'lift' ? Math.floor((sNow() - r.at) / 400) : -1,
  };
  const was = heard;
  heard = now;
  if (!was || (role() === 'tv' && !$focus.querySelector('.fc-bl'))) return;
  if (s === 'lift') {
    if (now.beat !== was.beat) Sfx.play('tap');
  } else if (s !== was.s) {
    if (s === 'show') Sfx.play('sparkle');
    else if (was.s === 'mix') Sfx.play('ding');
    else if (was.s === 'buzz' && s === 'pick') Sfx.play('ding');
    else if (s === 'late') Sfx.play('ding');
    else if (s === 'wrong' || s === 'miss') Sfx.play('fail');
    else if (s === 'end') Sfx.play(was.s === 'lift' ? 'cheer' : 'sparkle');
    else if (was.s === 'wrong') Sfx.play('ding');
  } else if (now.q === was.q && now.n > was.n) Sfx.play('ok', 0.5);
  else if (now.left !== was.left && now.left && Number(now.left) <= 3) Sfx.play('tap');
}

let seen = '';
whilePlaying('blink', 100, () => {
  const m = st();
  const s = state(m);
  listen(m, s);
  document.querySelectorAll('#app .bl-left').forEach((el) => {
    const v = left(m, s);
    if (!v || el.textContent === v) return;
    el.textContent = v;
    el.classList.toggle('hurry', !!hurry(v));
  });
  if (s !== seen) {
    seen = s;
    if (S.tab === 'game') refresh();
  }
  if (isLive(s) && document.querySelector('.bl-live')) wake();
});

// ---- 按鈕 ----

const put = (o) => write(Object.fromEntries(Object.entries(o).map(([k, v]) => [`play/blink/${k}`, v])));

// 開始一次選碗。規則看 op（最早）、lim（最晚）、搶答看 qi 與 qt
const ask = (run, q, op, from) => {
  const len = run.len ? run.len * 1000 + TAIL : null;
  return { q, qi: q, op, qt: op - 6500, len, lim: len && from + len, rush: run.ans === 'rush' || null };
};

function begin(seed, lv, run) {
  const at = Math.round(sNow()) + LEAD;
  const op = at + SHOW + mix(seed, lv, levels(run)[lv - 1], run.trick).len + REST;
  return put({
    seed,
    lv,
    run,
    st: at,
    ...ask(run, `${lv}_0`, op, op + LAG),
    ...(run.ans === 'turn' && nextTurn(st(), [])),
    gv: null,
    rv: null,
    pick: null,
    buzz: null,
    hp: null,
  });
}

// 這一次選碗到這裡為止：記下誰選了哪個
const shut = (m, l) => ({ [`rv/${m.q}`]: { at: Math.round(sNow()), l } });
const nobody = (m) => {
  const h = m.rush && holder(m);
  const s = m.rush ? h && h.s : m.run.ans === 'turn' && m.tu;
  return shut(m, s ? [{ s }] : []);
};
const waiting = (s) => ['pick', 'buzz', 'late'].includes(s);

let nextAt = 0;
Object.assign(APP_ACT, {
  blStart: () => isIdle(st()) && begin(Math.floor(Math.random() * 2 ** 31), 1, cfg()),
  blLevel: () => {
    const m = st();
    return state(m) === 'end' && m.lv < m.run.n && begin(m.seed, m.lv + 1, m.run);
  },
  blOpen: () => {
    const m = st();
    const l = waiting(state(m)) ? answers(m) : [];
    return l.length > 0 && put(shut(m, l));
  },
  blNext: () => {
    const m = st();
    const s = state(m);
    if (Date.now() - nextAt < 450) return false; // 連點兩下會跳過一個人
    if (!canNext(m) || !(s === 'wrong' || (waiting(s) && !answers(m).length))) return false;
    const out = outSides(m).concat(
      nowShot(m).map((x) => x.s),
      m.tu || [],
    );
    nextAt = Date.now();
    return put({
      ...(s === 'wrong' ? {} : nobody(m)),
      ...ask(m.run, `${m.lv}_${Number(m.q.split('_')[1]) + 1}`, m.op, Math.round(sNow())),
      ...(m.rush ? {} : nextTurn(m, out)),
    });
  },
  blGive: () => {
    const m = st();
    const s = state(m);
    if (s === 'wrong') return put({ gv: true });
    return waiting(s) && !answers(m).length && put({ gv: true, ...nobody(m) });
  },
  blBuzz: () => {
    const m = st();
    if (!canBuzz(m, state(m))) return false;
    return put({ [`buzz/${m.q}/${S.uid}`]: { p: myPid(), at: serverTimestamp() } });
  },
  blPick: async (d) => {
    const m = st();
    const b = Number(d.d);
    if (!canPick(m, state(m)) || usedBowls(m).includes(b)) return false;
    const own = ((m.pick || {})[m.q] || {})[S.uid];
    if (own && own.b === b && own.p === myPid()) return true; // 重點同一個不算改，同票時才不會變成比較晚選
    saving = m.q;
    const ok = await put({ [`pick/${m.q}/${S.uid}`]: { p: myPid(), b, at: serverTimestamp() } });
    saving = '';
    if (!ok && S.online) toast('沒選到，再點一次');
    return true;
  },
  blHelp: (d) => {
    const m = st();
    if (!helping(m, state(m))) return false;
    const p = teamPlay() ? members(m.tu)[0].id : m.tu;
    return put({ [`hp/${m.q}`]: { p, b: Number(d.d), at: serverTimestamp() } });
  },
  blSet: (d) => isIdle(st()) && put({ [`cf/${d.id}`]: d.id === 'len' ? Number(d.d) : d.d }),
  blFlag: (d) => isIdle(st()) && put({ [`cf/${d.id}`]: !cfg()[d.id] }),
  blLevels: (d) => isIdle(st()) && put({ 'cf/n': Math.min(MAX_LV, Math.max(1, cfg().n + Number(d.d))) }),
});

// 自訂每關的下拉選單。先離開選單，存好後才會重畫（速度換了，次數的選項也要換）
APP_INPUT.blink = (el) => {
  el.blur();
  if (!isIdle(st())) return;
  const { c, ms, n } = levels(cfg())[el.dataset.i];
  put({ [`cf/lv/${el.dataset.i}`]: { c, ms, n, [el.dataset.f]: Number(el.value) } });
};

sure.blStop = () =>
  write(
    Object.fromEntries(
      Object.keys(st())
        .filter((k) => k !== 'cf')
        .map((k) => [`play/blink/${k}`, null]),
    ),
    '已取消',
  );
