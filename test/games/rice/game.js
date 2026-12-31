// 米有那麼簡單：每隊（或每個人）一欄，題目克數、秤到的克數，公布時最接近的亮起來
import {
  $focus,
  APPS,
  APP_ACT,
  APP_INPUT,
  S,
  Sfx,
  askBtn,
  calm,
  hostPlays,
  myPid,
  player,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sideOf,
  sure,
  teamPlay,
  teams,
  whilePlaying,
  write,
} from '../../room/api.js';

import about from './info.js';
import { esc, sleep, toast } from '../../shared/util.js';

const MAX = 6; // 個人玩最多幾個人比，再多電視放不下
const REVEAL_MS = 3500; // 公布時數字跳多久；跳完手機和主持人才看得到結果
const LABEL = { q: '要裝', m: '秤到' };

const st = () => plays().rice || {};
const g = (v) => (Number.isInteger(v) ? v : null);
const num = (r, k, id) => g((r[k] || {})[id]);
// 個人玩挑好的人。欄位 pick 是玩家 id 用逗號接起來
const chosen = () => (st().pick || '').split(',').filter(player);
// 一欄一隊；個人玩一欄一個人
const cols = () => (teamPlay() ? teams() : chosen().map(player));
const gap = (r, id) => (num(r, 'q', id) !== null && num(r, 'm', id) !== null ? Math.abs(r.m[id] - r.q[id]) : Infinity);
const best = (r) => Math.min(...cols().map((c) => gap(r, c.id)));
const winners = (r) => cols().filter((c) => gap(r, c.id) < Infinity && gap(r, c.id) === best(r));
const gapText = (n) => (n ? `差 ${n} 克` : '剛剛好！');
// 公布了、數字也跳完了。open 存公布的時間；舊資料是 true
const done = (r) => !!r.open && !(sNow() - (r.open === true ? 0 : r.open) < REVEAL_MS);
const hasNums = (r) => !!(r.q || r.m);

// 打了還沒存好的數字：欄位＋哪一欄 → 打的字
const wait = {};
const timers = {};
const forget = () =>
  Object.keys(wait).forEach((id) => {
    clearTimeout(timers[id]);
    delete wait[id];
  });

// 這一格填了沒（剛打、還沒存好的也算）
const filled = (k, id) => (wait[k + id] === undefined ? num(st(), k, id) !== null : wait[k + id] !== '');

// 題目和秤到的克數，一欄一格
function inputs(r) {
  const cs = cols();
  const inp = (k, c) => {
    const dk = `rc${k}${c.id}`;
    if (wait[k + c.id] === undefined) S.drafts[dk] = String(num(r, k, c.id) ?? '');
    return `<label class="fld"><span class="small">${esc(c.n)}${LABEL[k]}</span><input data-draft="${esc(
      dk,
    )}" data-app="rice" data-k="${k}" data-t="${esc(
      c.id,
    )}" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="克"></label>`;
  };
  return (
    `<p class="sub">題目</p><div class="grid2">${cs.map((c) => inp('q', c)).join('')}</div>` +
    `<p class="sub">秤到</p><div class="grid2">${cs.map((c) => inp('m', c)).join('')}</div>`
  );
}
const clearBtn = (r) =>
  hasNums(r) && !r.open ? `<div class="acts">${askBtn('rcClear', '清空', '確定清空')}</div>` : '';

let shown = '';
let colKey = '';
let doneTimer;
let game = '';
APPS.rice = {
  ...about,
  go: ['rcOpen'], // 按了這些，電視就切到遊戲畫面
  art: '<path d="M60 82V30M42 82h36"/><g class="tilt"><path d="M24 34h72"/><path d="M24 34l-12 20h24zM96 34l-12 20h24z"/></g><circle class="fc drop" cx="21" cy="46" r="2.2"/><circle class="fc drop" style="--d:1" cx="25" cy="46" r="2.2"/><circle class="fc drop" style="--d:2" cx="29" cy="46" r="2.2"/><circle class="f2" cx="60" cy="26" r="4"/>',
  idle() {
    const r = st();
    return r.open ? done(r) : !hasNums(r);
  },
  next() {
    const cs = cols();
    return st().open
      ? {
          act: 'rcNew',
          label: '再一局',
          disabled: !done(st()),
          tip: done(st()) ? '' : '看誰最接近',
          alt: { act: 'rcHide', label: '收起結果' },
        }
      : {
          act: 'rcOpen',
          label: '公布',
          tip:
            cs.length < 2
              ? '先選誰要比'
              : cs.every((c) => filled('q', c.id) && filled('m', c.id))
                ? ''
                : '先填要裝和秤到',
        };
  },
  result() {
    const r = st();
    if (!done(r)) return null;
    const ids = winners(r).map((c) => c.id);
    if (!ids.length) return null;
    // 收起來再公布、數字沒變就是同一個結果；「再一局」會換 n，剛好同樣數字也算新的
    const round = `rice:${r.n || 0}:${teamPlay() ? 't' : 'p'}:`;
    const nums = cols().map((c) => [c.id, num(r, 'q', c.id), num(r, 'm', c.id)].join('-'));
    return { key: round + nums, round, ...(teamPlay() ? { t: ids } : { p: ids }) };
  },
  setup() {
    if (teamPlay()) return '';
    const on = chosen();
    return `<p class="sub">誰要比 <span class="soft small">2 到 ${MAX} 個人</span></p><div class="picks">${players()
      .map(
        (p) =>
          `<button class="btn" data-act="rcPick" data-id="${esc(p.id)}" aria-pressed="${on.includes(p.id)}">${esc(
            p.n,
          )}</button>`,
      )
      .join('')}</div>`;
  },
  more: () => clearBtn(st()),
  must() {
    const r = st();
    return r.open || cols().length < 2 ? '' : `<p class="soft rc-say">填好按「公布」</p>${inputs(r)}`;
  },
  host() {
    const r = st();
    if (cols().length < 2)
      return `<p class="banner info" style="margin-top:var(--space-md)">在設定挑 2 到 ${MAX} 個人比</p>`;
    return (done(r) ? APPS.rice.watch() : '') + inputs(r) + clearBtn(r);
  },
  watch() {
    const r = st();
    const cs = cols();
    if (cs.length < 2)
      return `<p class="soft" style="margin-top:var(--space-md)">${
        hostPlays() ? `下面挑 2 到 ${MAX} 個人比` : '等主持人挑人比。'
      }</p>`;
    if (hostPlays() && !r.open) return ''; // 填數字的格子就在下面，不用再列一次
    const mine = sideOf(myPid());
    const win = done(r) ? winners(r).map((c) => c.id) : [];
    const gram = (k, id) => (num(r, k, id) === null ? '？' : `${num(r, k, id)} 克`);
    return `<ol class="stp-res">${cs
      .map(
        (c) =>
          `<li class="item${c.id === mine ? ' mine' : ''}"><span class="who"><b>${esc(c.n)}${
            c.id === mine ? '（你）' : ''
          }</b><span class="soft small">要裝 ${gram('q', c.id)}・秤到 ${gram('m', c.id)}</span></span>${
            done(r) && gap(r, c.id) < Infinity ? `<span>${gapText(gap(r, c.id))}</span>` : ''
          }${win.includes(c.id) ? '<span class="tag on">最接近</span>' : ''}</li>`,
      )
      .join('')}</ol>`;
  },
  tv() {
    shown = '';
    colKey = '';
    return '<div class="fc-page rc"></div>';
  },
  update() {
    const r = st();
    const page = $focus.querySelector('.rc');
    if (!page) return;
    const cs = cols();
    const ck = JSON.stringify(cs.map((c) => [c.id, c.n]));
    if (ck !== colKey) {
      colKey = ck;
      shown = '';
      page.style.setProperty('--n', cs.length);
      page.style.setProperty('--half', Math.ceil(cs.length / 2));
      page.classList.toggle('many', cs.length > 2);
      page.innerHTML =
        cs
          .map(
            (c) =>
              `<div class="rc-col ${teamPlay() ? `tc${c.o}` : 'one'}" data-t="${esc(c.id)}"><p class="rc-team">${
                teamPlay() ? shape(c.o) : ''
              }<span>${esc(
                c.n,
              )}</span></p><p class="rc-lab">目標</p><p class="rc-num rc-q"></p><p class="rc-lab">秤到</p><p class="rc-num rc-m"></p><p class="rc-diff"></p><p class="rc-badge"></p></div>`,
          )
          .join('') || '<p class="fc-big rc-none">等主持人挑人</p>';
    }
    cs.forEach((c) => {
      const col = page.querySelector(`[data-t="${c.id}"]`);
      ['q', 'm'].forEach((k) => {
        const n = num(r, k, c.id);
        col.querySelector(`.rc-${k}`).innerHTML = n === null ? '？' : `${n}<small>克</small>`;
      });
    });
    const k = r.open ? JSON.stringify([r.open, r.q, r.m]) : '';
    if (k === shown) return;
    shown = k;
    page.querySelectorAll('.rc-diff,.rc-badge').forEach((el) => {
      el.innerHTML = '';
    });
    page.querySelectorAll('.rc-col').forEach((el) => el.classList.remove('won'));
    if (k) reveal(r, page, k);
  },
  // 換了一局，沒存成的數字就丟掉；數字跳完了，手機畫面補重畫一次
  onRoom() {
    const { n, open } = st();
    const now = `${((S.room.show || {}).cur || {}).t}:${n}`;
    if (now !== game) forget();
    game = now;
    clearTimeout(doneTimer);
    if (open && !done(st())) doneTimer = setTimeout(refresh, REVEAL_MS + 50 - (sNow() - open));
  },
};

async function reveal(r, page, my) {
  const cs = cols();
  const win = winners(r).map((c) => c.id);
  while (true) {
    if (shown !== my || !page.isConnected) return;
    const p = calm.matches || done(r) ? 1 : Math.max(0, sNow() - r.open) / REVEAL_MS;
    const e = 1 - Math.pow(1 - p, 2);
    cs.forEach((c) => {
      const el = page.querySelector(`[data-t="${c.id}"] .rc-diff`);
      if (el && gap(r, c.id) < Infinity) el.textContent = `差 ${Math.round(gap(r, c.id) * e)} 克`;
    });
    if (p >= 1) break;
    await sleep(40);
  }
  cs.forEach((c) => {
    const col = page.querySelector(`[data-t="${c.id}"]`);
    if (!col) return;
    if (gap(r, c.id) < Infinity) col.querySelector('.rc-diff').textContent = gapText(gap(r, c.id));
    if (win.includes(c.id)) {
      col.classList.add('won');
      col.querySelector('.rc-badge').innerHTML = '<span class="rc-win">最接近！</span>';
    }
  });
}

// 聲音：公布時開始跳、跳完。切到一半才進來的不補播
let heard = null;
whilePlaying('rice', 200, () => {
  const r = st();
  const now = !r.open ? 'fill' : done(r) ? 'done' : 'roll';
  const was = heard;
  const hidden = role() === 'tv' && !$focus.querySelector('.rc');
  if (was && hidden && now === 'roll') return; // 公布先到、畫面後到：等電視切過來再播
  heard = now;
  if (!was || was === now || hidden) return;
  if (now === 'roll') Sfx.play('roll');
  else if (was === 'roll' && now === 'done') Sfx.play('cheer');
});

// 存一格。沒存成的字留著，按公布時再存一次
async function saveNum(k, id) {
  const text = wait[k + id];
  if (text === undefined) return true;
  const n = text === '' ? null : Number(text);
  if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 99999)) {
    toast('請輸入克數');
    return false;
  }
  if (!(await write({ [`play/rice/${k}/${id}`]: n }))) return false;
  if (wait[k + id] === text) delete wait[k + id];
  return true;
}

const reset = (more) => {
  forget();
  return write({ 'play/rice/q': null, 'play/rice/m': null, 'play/rice/open': null, 'play/rice/n': sNow(), ...more });
};

APP_ACT.rcOpen = async () => {
  const cs = cols();
  if (cs.length < 2) {
    toast(`先挑 2 到 ${MAX} 個人`);
    return false;
  }
  for (const c of cs) for (const k of ['q', 'm']) if (!(await saveNum(k, c.id))) return false;
  const miss = cs.filter((c) => gap(st(), c.id) === Infinity);
  if (miss.length) {
    toast(`還缺 ${miss.map((c) => c.n).join('、')} 的數字`);
    return false;
  }
  return write({ 'play/rice/open': sNow() });
};
APP_ACT.rcHide = async () => {
  if (await write({ 'play/rice/open': null })) scrollTo(0, 0); // 回到填數字的地方
};
APP_ACT.rcNew = async () => {
  if (await reset()) scrollTo(0, 0);
};
// 換人比就是新的一局
APP_ACT.rcPick = (d) => {
  const on = chosen();
  if (!on.includes(d.id) && on.length >= MAX) {
    toast(`最多 ${MAX} 個人`);
    return false;
  }
  const list = on.includes(d.id) ? on.filter((id) => id !== d.id) : on.concat(d.id);
  return reset({ 'play/rice/pick': list.join(',') || null });
};
sure.rcClear = () => reset();

APP_INPUT.rice = (el) => {
  const { k, t } = el.dataset;
  const id = k + t;
  wait[id] = el.value.normalize('NFKC').trim();
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => saveNum(k, t), 300);
};
