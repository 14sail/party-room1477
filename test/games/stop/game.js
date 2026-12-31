// 按停！：系統隨機出一個秒數，數字從 0 往上跳，大家在手機上按「停！」，最接近的贏
import {
  $focus,
  APPS,
  APP_ACT,
  APP_INPUT,
  S,
  Sfx,
  askBtn,
  capOnly,
  hostPlays,
  myPid,
  nameOf,
  player,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sure,
  team,
  teamOf,
  teamPlay,
  teams,
  whilePlaying,
  whyNot,
  write,
} from '../../room/api.js';

import about from './info.js';
import { esc, store } from '../../shared/util.js';

const st = () => plays().stop || {};
const CD = 3000;
const OVER = 8000; // 倒數 3 秒；超過目標 8 秒就不能再按
const VIS = { on: '一直看得到', 3: '3 秒後消失', off: '看不到' };
const sec = (ms) => (ms / 1000).toFixed(2);
// 目標秒數範圍：主持人設定（存在這台手機），預設 3–60 秒；上限 99（超過目標 8 秒才收，規則最多收 120 秒）
const LO = 3;
const HI = 60;
const MAX = 99;
if (S.drafts.stpLo === undefined) {
  const r = (store.get('stp-range') || '').split('-');
  S.drafts.stpLo = r[1] ? r[0] : String(LO);
  S.drafts.stpHi = r[1] ? r[1] : String(HI);
}

function range() {
  let lo = Math.round(+S.drafts.stpLo);
  let hi = Math.round(+S.drafts.stpHi);
  if (!(lo >= 1)) lo = LO;
  if (!(hi >= 1)) hi = HI;
  lo = Math.min(lo, MAX);
  hi = Math.min(hi, MAX);
  if (lo > hi) [lo, hi] = [hi, lo];
  return [lo, hi];
}

const newTarget = () => {
  const [lo, hi] = range();
  return lo * 1000 + Math.round(Math.random() * (hi - lo) * 100) * 10;
};

const inRange = (tg) => {
  const [lo, hi] = range();
  return tg >= lo * 1000 && tg <= hi * 1000;
};

function stage(s) {
  if (!s.st) return 'idle';
  if (s.open) return 'open';
  const t = sNow();
  if (t < s.st) return 'cd';
  return t < s.st + s.tg + OVER ? 'run' : 'late';
}

// 現在要顯示的大數字：倒數 3 2 1，開始後是經過的整數秒；設成看不到就是 ？
function bigNum(s) {
  const p = stage(s);
  const t = sNow();
  if (p === 'cd') return String(Math.ceil((s.st - t) / 1000));
  if (p !== 'run' && p !== 'late') return '';
  const el = t - s.st;
  const vis = s.vis || '3';
  return vis === 'on' || (vis === '3' && el < 3000) ? String(Math.floor(el / 1000)) : '?';
}

// 這一局能按的人：進房了；隊伍玩要有隊，只讓小隊長時要是小隊長
const canHit = () =>
  players().filter((p) => p.by && (!teamPlay() || (teamOf(p.id) && (!capOnly() || team(teamOf(p.id)).cap === p.id))));

function withRank(list) {
  list.forEach((r, i) => {
    r.rank = i && r.d === list[i - 1].d ? list[i - 1].rank : i + 1;
  });
  return list;
}

function results(s) {
  const list = withRank(
    Object.values(s.hit || {})
      .filter((h) => player(h.p))
      .map((h) => ({ p: h.p, ms: h.ms, d: Math.abs(h.ms - s.tg) }))
      .sort((a, b) => a.d - b.d),
  );
  const pressed = new Set(list.map((r) => r.p));
  const miss = canHit().filter((p) => !pressed.has(p.id));
  // 隊伍成績＝隊裡最接近的那一個人
  const ts = teamPlay()
    ? withRank(
        teams()
          .map((t) => ({ ...list.find((r) => teamOf(r.p) === t.id), t }))
          .filter((r) => r.p)
          .sort((a, b) => a.d - b.d),
      )
    : [];
  return { list, miss, ts };
}

const myHit = (s) => Object.values(s.hit || {}).find((h) => h.p === myPid());

const TV_ROWS = 5; // 電視放得下幾列；完整名單在手機上看

function resultHtml(s, tv) {
  const { list, miss, ts } = results(s);
  if (!list.length) return '<p class="soft" style="margin-top:var(--space-md)">沒有人按。</p>';
  const row = (r, mine, name, by) =>
    `<li class="item${mine ? ' mine' : ''}${r.rank === 1 ? ' first' : ''}"><span class="rk">${
      r.rank
    }</span><span class="who"><b>${name}</b><span class="soft small">${by}${sec(r.ms)} 秒・差 ${sec(
      r.d,
    )}</span></span></li>`;
  const me = myPid();
  const solo = tv ? list.slice(0, TV_ROWS) : list;
  return `${
    ts.length
      ? `<div class="stp-set"><p class="sub">隊伍</p><ol class="stp-res">${ts
          .map((r) =>
            row(
              r,
              r.t.id === teamOf(me),
              `<span class="chip tc${r.t.o}">${shape(r.t.o)}${esc(r.t.n)}</span>`,
              `${esc(nameOf(r.p))}・`,
            ),
          )
          .join('')}</ol></div>`
      : ''
  }<div class="stp-set">${ts.length ? '<p class="sub">個人</p>' : ''}<ol class="stp-res">${solo
    .map((r) => row(r, r.p === me, esc(nameOf(r.p)), ''))
    .join('')}</ol></div>${
    miss.length ? `<p class="soft small stp-miss">沒按：${miss.map((p) => esc(p.n)).join('、')}</p>` : ''
  }`;
}

APPS.stop = {
  ...about,
  go: ['stpStart'], // 按了這些，電視就切到遊戲畫面
  art: `<circle cx="60" cy="52" r="30"/><path d="M53 14h14M60 14v8M84 28l5-5"/><path class="a2 spin" style="--o:60px 52px" d="M60 52V30"/><circle class="fi" cx="60" cy="52" r="3.5"/>${[
    0, 1, 2, 3, 4, 5, 6, 7,
  ]
    .map((i) => {
      const a = (i * Math.PI) / 4;
      return `<circle class="fc blink" style="--d:${i}" cx="${(60 + 22 * Math.sin(a)).toFixed(1)}" cy="${(
        52 -
        22 * Math.cos(a)
      ).toFixed(1)}" r="2"/>`;
    })
    .join('')}`,
  next() {
    const p = stage(st());
    const mine = !whyNot() && !myHit(st());
    return p === 'idle' || p === 'open'
      ? { act: 'stpStart', label: p === 'open' ? '再一局' : '開始' }
      : {
          act: 'stpOpen',
          label: '揭曉',
          disabled: p === 'cd',
          hold: p === 'run' && mine && '你還沒按，確定？',
          tip:
            p === 'cd'
              ? '準備，倒數中'
              : p === 'run' && hostPlays() && mine
                ? '覺得到了就按「停！」'
                : p === 'run' && results(st()).miss.length
                  ? '等大家按完，再揭曉'
                  : '',
        };
  },
  idle() {
    return ['idle', 'open'].includes(stage(st()));
  },
  setup() {
    const tg = S.drafts.stpTg && inRange(S.drafts.stpTg) ? S.drafts.stpTg : newTarget();
    S.drafts.stpTg = tg;
    const vis = S.drafts.stpVis || st().vis || '3';
    const num = (k, label) =>
      `<label class="fld"><span class="small">${label}</span><input data-draft="${
        k
      }" data-app="stop" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="${label}"></label>`;
    return `<p class="sub">${stage(st()) === 'open' ? '下一局' : '這一局'}</p><p class="stp-tg" style="margin-top:0">目標 <b class="stp-next">${sec(
      tg,
    )}</b> 秒</p><div class="acts" style="justify-content:center;margin-top:var(--space-xs)"><button class="btn sm" data-act="stpReroll">換一個秒數</button></div><p class="sub">秒數範圍</p><div class="grid2">${num(
      'stpLo',
      '最少（秒）',
    )}${num('stpHi', '最多（秒）')}</div><p class="sub">數字</p><div class="seg">${Object.entries(VIS)
      .map(
        ([k, t]) => `<button class="btn sm" data-act="stpVis" data-d="${k}" aria-pressed="${vis === k}">${t}</button>`,
      )
      .join('')}</div>`;
  },
  result() {
    const s = st();
    if (stage(s) !== 'open') return null;
    const { list, ts } = results(s);
    const win = (teamPlay() ? ts : list).filter((r) => r.rank === 1);
    return win.length
      ? { key: `stop:${s.st}`, p: win.map((r) => r.p), t: win.flatMap((r) => (r.t ? r.t.id : [])) }
      : null;
  },
  more() {
    return APPS.stop.idle() ? '' : `<div class="acts">${askBtn('stpStop', '這局不算', '確定不算')}</div>`;
  },
  host() {
    const s = st();
    const p = stage(s);
    if (p === 'idle') return '';
    const tg = `<p class="stp-tg">目標 <b>${sec(s.tg)}</b> 秒</p>`;
    if (p === 'open') return tg + resultHtml(s);
    return `${tg}<p class="stp-n stp-live">${bigNum(s)}</p><p class="turn" style="margin-top:0"><span class="stp-count">${
      Object.keys(s.hit || {}).length
    }</span> / ${canHit().length} 人按了</p>${APPS.stop.more()}`;
  },
  phone() {
    const s = st();
    const p = stage(s);
    const mine = myHit(s);
    const no = whyNot();
    if (p === 'idle')
      return `<p class="soft" style="margin-top:var(--space-md)">${
        no ? esc(no) : hostPlays() ? '選好就按「開始」' : '等主持人開始。'
      }</p>`;
    let h = `<p class="stp-tg">目標 <b>${sec(s.tg)}</b> 秒</p>`;
    if (p === 'open') return h + resultHtml(s);
    if (mine)
      return `${h}<p class="stp-n">${sec(mine.ms)}</p><p class="turn" style="margin-top:0">${
        !hostPlays()
          ? '按了！等揭曉'
          : `${Object.keys(s.hit).length} / ${canHit().length} 人按了</p><p class="soft" style="text-align:center">${
              p === 'run' && results(s).miss.length ? '等大家按完' : '按「揭曉」'
            }`
      }</p>`;
    h += `<p class="stp-n stp-live">${bigNum(s)}</p>`;
    if (no) return `${h}<p class="turn" style="margin-top:0">${esc(no)}</p>`;
    if (p === 'late') return `${h}<p class="turn" style="margin-top:0">時間過了</p>`;
    return `${h}<button class="btn go stp-btn" data-act="stpHit"${p === 'run' ? '' : ' disabled'}>停！</button>`;
  },
  tv() {
    return '<div class="fc-page fc-stp"><p class="stp-tg"></p><p class="stp-n"></p><p class="stp-sub"></p><div class="stp-box"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.fc-stp');
    if (!page) return;
    const s = st();
    const p = stage(s);
    const n = Object.keys(s.hit || {}).length;
    const num = bigNum(s);
    page.querySelector('.stp-tg').innerHTML = p === 'idle' ? '按停！' : `目標 <b>${sec(s.tg)}</b> 秒`;
    page.querySelector('.stp-n').textContent = p === 'open' ? '' : p === 'idle' ? '' : num;
    page.querySelector('.stp-sub').textContent =
      p === 'idle'
        ? '等主持人開始'
        : p === 'open'
          ? ''
          : p === 'late'
            ? '時間到'
            : p === 'cd'
              ? '準備'
              : `${n} / ${canHit().length} 人按了`;
    const k = p === 'open' ? `open${teamPlay()}${JSON.stringify([s.hit || {}, players(), teams()])}` : '';
    const box = page.querySelector('.stp-box');
    if (box.dataset.k !== k) {
      box.dataset.k = k;
      box.innerHTML = p === 'open' ? resultHtml(s, true) : '';
    }
  },
  sound() {},
};

// 聲音：倒數每秒一聲、開始鈴聲、看得到數字時每秒一聲、有人按、揭曉。跟著階段走，切到一半才進來的不補播
let heard = null;
function listen(s, p) {
  const now = { p, num: bigNum(s), n: Object.keys(s.hit || {}).length };
  const was = heard;
  heard = now;
  if (!was || (role() === 'tv' && !$focus.querySelector('.fc-stp'))) return;
  if (p === 'cd' && now.num !== was.num) Sfx.play('tap');
  else if (p === 'run' && was.p === 'cd') Sfx.play('bell');
  else if (p === 'run' && now.num !== was.num && now.num !== '?') Sfx.play('tap', 0.5);
  if (p === 'run' && was.p === 'run' && now.n !== was.n) Sfx.play('ding', 0.6);
  if (p === 'open' && was.p !== 'open') Sfx.play('fanfare');
}

let lastPhase = '';
// 每 0.1 秒：電視跟著跳；手機與主持人只換大數字，階段變了才整頁重畫
whilePlaying('stop', 100, () => {
  const s = st();
  const p = stage(s);
  listen(s, p);
  document.querySelectorAll('#app .stp-live').forEach((el) => {
    const v = bigNum(s);
    if (el.textContent !== v) el.textContent = v;
  });
  if (p !== lastPhase) {
    lastPhase = p;
    if (S.tab === 'game') refresh();
  }
});

// 按下去那一刻就算時間（不等放開），寫自己那一筆；一人只能按一次（規則也擋）
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-act=stpHit]');
  if (!b || b.disabled) return;
  const s = st();
  const t = sNow();
  const pid = myPid();
  if (stage(s) !== 'run' || whyNot() || myHit(s)) return;
  e.preventDefault();
  b.disabled = true;
  b.textContent = '按了！';
  write({ [`play/stop/hit/${S.uid}`]: { p: pid, ms: Math.round(t - s.st), st: s.st } });
});

APP_ACT.stpHit = () => false;
APP_ACT.stpReroll = () => {
  S.drafts.stpTg = newTarget();
};

// 改範圍：記在這台手機；目前的目標不在範圍裡就重抽，只換畫面上的數字（不整頁重畫，免得打字被打斷）
APP_INPUT.stop = () => {
  const [lo, hi] = range();
  store.set('stp-range', `${lo}-${hi}`);
  if (!S.drafts.stpTg || !inRange(S.drafts.stpTg)) {
    S.drafts.stpTg = newTarget();
    const b = document.querySelector('#app .stp-next');
    if (b) b.textContent = sec(S.drafts.stpTg);
  }
};

APP_ACT.stpVis = (d) => {
  S.drafts.stpVis = d.d;
};

APP_ACT.stpStart = () => {
  const tg = S.drafts.stpTg && inRange(S.drafts.stpTg) ? S.drafts.stpTg : newTarget();
  delete S.drafts.stpTg;
  return write({ 'play/stop': { tg, vis: S.drafts.stpVis || st().vis || '3', st: sNow() + CD, t: sNow() } });
};

APP_ACT.stpOpen = () => write({ 'play/stop/open': true });
sure.stpStop = () => write({ 'play/stop': null }, '已取消');
