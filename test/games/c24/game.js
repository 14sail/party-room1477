// 就你最會算：系統出四個 0–9 的數字（一定算得出 24）。倒數 3 秒翻開，沒有時間限制；
// 玩家手機右上角「想到了」搶答，照伺服器收到的先後排名；主持人可偷看、公布全部解答。
// 搶答借用規則裡 play/<遊戲>/buzz/<題>/<uid> 那套（我畫我猜也用）：一題一人一次、伺服器時間、公布後不能再按
import { serverTimestamp } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  S,
  Sfx,
  face,
  myPid,
  nameOf,
  player,
  plays,
  refresh,
  sNow,
  tx,
  whilePlaying,
  write,
} from '../../room/api.js';

import about from './info.js';
import { esc } from '../../shared/util.js';

const CD = 3000;
const st = () => plays().c24 || {};
const qi = (m) => m.qi || 1;

function state(m) {
  if (!/^\d{4}$/.test(m.d || '')) return 'none';
  if (!m.st) return 'idle';
  if ((m.rv || {})[qi(m)]) return 'open';
  return sNow() < m.st + CD ? 'cd' : 'run';
}

// 解題：分數運算窮舉所有組合。先排整數過程、不用除法、不出負數的解，同一組數字換順序的只留一個
const solved = {};

function solve(digits) {
  if (solved[digits]) return solved[digits];
  const out = new Map();
  const gcd = (a, b) => {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) [a, b] = [b, a % b];
    return a || 1;
  };
  const wrap = (x, p) => (x.p < p ? `(${x.e})` : x.e);
  function join(a, b, op) {
    let n;
    let d;
    let e;
    let p;
    if (op === '+') {
      n = a.n * b.d + b.n * a.d;
      d = a.d * b.d;
      e = [a.e, b.e].sort().join(' + ');
      p = 1;
    } else if (op === '−') {
      n = a.n * b.d - b.n * a.d;
      d = a.d * b.d;
      e = `${a.e} − ${wrap(b, 2)}`;
      p = 1;
    } else if (op === '×') {
      n = a.n * b.n;
      d = a.d * b.d;
      e = [wrap(a, 2), wrap(b, 2)].sort().join(' × ');
      p = 2;
    } else {
      n = a.n * b.d;
      d = a.d * b.n;
      e = `${wrap(a, 2)} ÷ ${wrap(b, 3)}`;
      p = 2;
    }
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    n /= g;
    d /= g;
    return { n, d, e, p, bad: a.bad + b.bad + (d !== 1 ? 4 : 0) + (n < 0 ? 2 : 0) + (op === '÷' ? 1 : 0) };
  }
  (function rec(xs) {
    if (xs.length === 1) {
      const x = xs[0];
      if (x.n === 24 && x.d === 1 && !out.has(x.e)) out.set(x.e, x.bad);
      return;
    }
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++) {
        const a = xs[i];
        const b = xs[j];
        const rest = xs.filter((_, k) => k !== i && k !== j);
        const next = [join(a, b, '+'), join(a, b, '×'), join(a, b, '−'), join(b, a, '−')];
        if (b.n) next.push(join(a, b, '÷'));
        if (a.n) next.push(join(b, a, '÷'));
        next.forEach((c) => rec(rest.concat([c])));
      }
  })([...digits].map((c) => ({ n: Number(c), d: 1, e: c, p: 3, bad: 0 })));
  const seen = new Set();
  const list = [...out]
    .sort((x, y) => x[1] - y[1] || x[0].length - y[0].length)
    .map((x) => x[0])
    .filter((e) => {
      const k = [...e.replace(/ /g, '')].sort().join('');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return (solved[digits] = list);
}

function pick(old) {
  for (let i = 0; i < 500; i++) {
    const d = Array.from({ length: 4 }, () => Math.floor(Math.random() * 10))
      .sort((a, b) => a - b)
      .join('');
    if (d !== old && solve(d).length) return d;
  }
  return '3388';
}

// 這一題按「想到了」的人，照伺服器收到的時間排
const buzzes = (m) =>
  Object.entries((m.buzz || {})[qi(m)] || {})
    .map(([u, b]) => ({ u, p: b.p, at: b.at }))
    .filter((b) => player(b.p) && typeof b.at === 'number')
    .sort((a, b) => a.at - b.at);
const myBuzz = (m) => buzzes(m).find((b) => b.p === myPid());

const digitsHtml = (d) =>
  `<p class="c24-host" role="img" aria-label="題目 ${[...d].join(' ')}">${[...d]
    .map((c) => `<span>${c}</span>`)
    .join('')}</p>`;

const cards = (d, back) =>
  `<div class="c24-cards${back ? ' back' : ''}">${[...(back ? '????' : d)]
    .map((c, i) => `<b style="--i:${i}">${c}</b>`)
    .join('')}</div>`;

const orderHtml = (m, cls) => {
  const l = buzzes(m);
  return l.length
    ? `<ol class="c24-order ${cls || ''}">${l
        .map(
          (b, i) =>
            `<li class="${b.p === myPid() ? 'mine' : ''}"><span class="rk">${i + 1}</span>${face(b.p)}<b>${esc(
              nameOf(b.p),
            )}</b></li>`,
        )
        .join('')}</ol>`
    : '';
};

const solHtml = (d) => {
  const l = solve(d);
  return `<p class="sub">全部解答・${l.length} 種</p><ol class="c24-sol">${l
    .map((e) => `<li>${esc(e)}</li>`)
    .join('')}</ol>`;
};

let peek = false;
let view = '';
let last = null;
APPS.c24 = {
  ...about,
  go: ['c24Start'], // 按了這些，電視就切到遊戲畫面
  art: `${[0, 1, 2, 3]
    .map(
      (i) =>
        `<g class="bob" style="--d:${i}"><rect x="${
          8 + i * 27
        }" y="38" width="22" height="30" rx="3"/><circle class="f2" cx="${19 + i * 27}" cy="53" r="3.2"/></g>`,
    )
    .join(
      '',
    )}<path class="a2 blink" d="M14 18h10M19 13v10"/><path class="ac blink" style="--d:2" d="M43 18h10"/><path class="aa blink" style="--d:4" d="M72 13l8 8M80 13l-8 8"/><path class="a2 blink" style="--d:6" d="M98 18h10"/><circle class="f2 blink" style="--d:6" cx="103" cy="12.5" r="1.8"/><circle class="f2 blink" style="--d:6" cx="103" cy="23.5" r="1.8"/>`,
  host() {
    const m = st();
    const s = state(m);
    let h = `<p class="sub">第 ${qi(m)} 題</p>`;
    if (s === 'none')
      return `${h}<div class="acts"><button class="btn go big-go" data-act="c24New">出題</button></div>`;
    h += `<div class="big-host"><p class="t">${
      s === 'idle' ? '還沒開始' : s === 'cd' ? '準備' : s === 'run' ? `${buzzes(m).length} 人想到了` : '已公布'
    }</p>${digitsHtml(m.d)}</div>`;
    if (s === 'idle')
      return `${
        h
      }<button class="btn go big-go" data-act="c24Start">開始</button><div class="acts"><button class="btn" data-act="c24New">換一題</button></div>`;
    h += orderHtml(m);
    if (s === 'open')
      h += `<div class="acts"><button class="btn go" data-act="c24New">下一題</button></div>${solHtml(m.d)}`;
    else
      h += `<div class="acts"><button class="btn go" data-act="c24Open">公布解答</button><button class="btn sm" data-act="c24Peek">${
        peek ? '藏起解答' : '看解答'
      }</button></div>${peek ? solHtml(m.d) : ''}`;
    return h;
  },
  phone() {
    const m = st();
    const s = state(m);
    if (s === 'none' || s === 'idle') return '<p class="soft" style="margin-top:var(--space-md)">等主持人出題。</p>';
    if (s === 'cd') return `<p class="stp-n">${Math.max(1, Math.ceil((m.st + CD - sNow()) / 1000))}</p>`;
    const me = myBuzz(m);
    const pid = myPid();
    let h = digitsHtml(m.d);
    if (s === 'run')
      h += pid
        ? me
          ? `<p class="turn">第 ${buzzes(m).findIndex((b) => b.u === me.u) + 1} 個想到</p>`
          : '<button class="btn go c24-buzz" data-act="c24Buzz">想到了</button>'
        : '<p class="soft">選了名字才能搶答。</p>';
    h += orderHtml(m);
    return h + (s === 'open' ? solHtml(m.d) : '');
  },
  tv() {
    view = '';
    last = null;
    return '<div class="fc-page c24"><p class="mm-top"></p><div class="mm-main"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.c24');
    if (!page) return;
    const m = st();
    const s = state(m);
    const r = qi(m);
    const l = buzzes(m);
    const top = `<span>第 ${r} 題</span><span>目標 24</span>`;
    const $top = page.querySelector('.mm-top');
    if ($top.innerHTML !== top) $top.innerHTML = top;
    const digit = s === 'cd' ? Math.max(1, Math.ceil((m.st + CD - sNow()) / 1000)) : 0;
    const k = s === 'cd' ? `cd:${digit}` : `${s}:${r}:${m.d}:${l.map((b) => b.p).join(',')}`;
    const main = page.querySelector('.mm-main');
    if (k !== view) {
      view = k;
      if (s === 'open') {
        const sol = solve(m.d);
        const cols = sol.length > 6 ? 2 : 1;
        main.innerHTML = `${cards(m.d, false)}<ol class="c24-all" style="--cols:${cols}">${sol
          .map((e) => `<li>${esc(e)}</li>`)
          .join('')}</ol>`;
      } else
        main.innerHTML =
          s === 'none'
            ? '<p class="mm-n">準備出題</p>'
            : s === 'idle'
              ? `${cards('', true)}<p class="mm-n">準備好了嗎？</p>`
              : s === 'cd'
                ? `<p class="mm-big">${digit}</p>`
                : cards(m.d) + (orderHtml(m, 'tv') || '<p class="mm-n">想到了就按！</p>');
      // 解答放不下就縮字（照實際寬高量，不靠估）
      const all = main.querySelector('.c24-all');
      if (all) {
        let size = Math.min(innerHeight * 0.07, innerWidth * 0.05);
        all.style.fontSize = `${size}px`;
        while (size > 12 && (all.scrollHeight > all.clientHeight + 1 || all.scrollWidth > all.clientWidth + 1)) {
          size *= 0.9;
          all.style.fontSize = `${size}px`;
        }
      }
    }
    if (last) {
      if (s === 'cd' && digit !== last.digit) Sfx.play('tap');
      else if (s === 'run' && last.s === 'cd') Sfx.play('whoosh');
      else if (s === 'run' && last.s === 'run' && l.length > last.n) Sfx.play(last.n === 0 ? 'ding' : 'ok');
      else if (s === 'open' && last.s !== 'open') Sfx.play('sparkle');
    }
    last = { s, digit, n: l.length };
  },
};

const ct = (fn) => tx('play/c24', fn);
Object.assign(APP_ACT, {
  c24New: () => {
    peek = false;
    return ct((m) => {
      const s = state(m);
      if (s === 'cd' || s === 'run') return undefined;
      return { d: pick(m.d), qi: s === 'open' ? qi(m) + 1 : qi(m) };
    });
  },
  // qt 給規則用：伺服器時間過了 qt + 6.5 秒才收搶答，等於翻開數字那一刻（多留 0.3 秒給時鐘誤差）
  c24Start: () =>
    ct((m) => {
      if (state(m) !== 'idle') return undefined;
      const t = sNow();
      return { d: m.d, qi: qi(m), st: t, qt: t + CD - 7700 };
    }),
  c24Open: () => {
    const m = st();
    if (!['cd', 'run'].includes(state(m))) return false;
    return write({ [`play/c24/rv/${qi(m)}`]: true });
  },
  c24Peek: () => {
    peek = !peek;
  },
  c24Buzz: () => {
    const m = st();
    const pid = myPid();
    if (state(m) !== 'run' || !pid || myBuzz(m)) return false;
    return write({ [`play/c24/buzz/${qi(m)}/${S.uid}`]: { p: pid, at: serverTimestamp() } });
  },
});

// 投影每 0.2 秒更新；各台手機換階段（含倒數每一秒）時重畫
let seenK = '';
whilePlaying('c24', 200, () => {
  const m = st();
  const s = state(m);
  const k = s + (s === 'cd' ? Math.ceil((m.st + CD - sNow()) / 1000) : '');
  if (k !== seenK) {
    seenK = k;
    refresh();
  }
});
