// 手忙腳亂：每回合每隊輪流比，計時，主持人按答對／Pass
import { ref, update } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  APP_FORM,
  S,
  Sfx,
  askBtn,
  base,
  db,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sure,
  team,
  teamName,
  teams,
  tx,
  whilePlaying,
  write,
} from '../../room/api.js';

import about from './info.js';
import { $, clock, esc, fit } from '../../shared/util.js';
import { WORDS } from '../../shared/words.js';

const CD = 3000;
const LENS = [60, 90, 120, 180, 300];
const st = () => plays().mime || {};
const ms = (m) => (m.len || 180) * 1000;
const order = () => teams().map((t) => t.id);
const tm = (m) => (order().includes(m.tm) ? m.tm : order()[0] || '');
const rnd = (m) => m.r || 1;

function state(m) {
  if (!m.st) return 'idle';
  const t = sNow() - m.st;
  return t < CD ? 'cd' : m.en || t >= CD + ms(m) ? 'end' : 'run';
}

const left = (m) => Math.max(0, CD + ms(m) - (sNow() - m.st));
const bank = () => [...new Set(WORDS.concat((st().extra || '').split(/[\s,，、]+/).filter(Boolean)))];

function qAt(seed, k) {
  const b = bank();
  const a = b.map((_, i) => i);
  let s = seed >>> 0 || 1;
  const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return b[a[k % a.length]];
}

const res = (m) => m.res || {};
const done = (m, r) => order().every((t) => res(m)[`${r}_${t}`] !== undefined);
const nextTeam = (m, r) => order().find((t) => res(m)[`${r}_${t}`] === undefined && t !== tm(m)) || '';

function table(m) {
  const last = Math.max(rnd(m), ...Object.keys(res(m)).map((k) => parseInt(k, 10) || 0));
  const rows = [];
  for (let r = 1; r <= last; r++) {
    const vals = order().map((t) => res(m)[`${r}_${t}`]);
    if (vals.every((v) => v === undefined)) continue;
    const top = done(m, r) ? Math.max(...vals) : null;
    rows.push(
      `<li><span>第 ${r} 回合</span>${order()
        .map(
          (t, i) =>
            `<span class="${top !== null && vals[i] === top ? 'w' : ''}">${esc(teamName(t))} ${
              vals[i] === undefined ? '—' : vals[i]
            }</span>`,
        )
        .join('')}</li>`,
    );
  }
  return rows.length ? `<ol class="mm-table">${rows.join('')}</ol>` : '';
}

const winText = (m, r) => {
  const vals = order().map((t) => res(m)[`${r}_${t}`]);
  const top = Math.max(...vals);
  const w = order().filter((t, i) => vals[i] === top);
  return w.length > 1 ? '平手！' : `${esc(teamName(w[0]))} 贏！`;
};

let view = '';
let last = null;
APPS.mime = {
  ...about,
  go: ['mmStart'], // 按了這些，電視就切到遊戲畫面
  keep: ['extra'], // 主持人自己設的，重開一局也留著
  art: '<circle cx="54" cy="24" r="10"/><path d="M54 34v26M54 60l-11 20M54 60l11 20"/><path class="wave" style="--o:54px 42px" d="M54 42l-20-10"/><path class="wave" style="--o:54px 42px;--d:1" d="M54 42l20-10"/><path class="a2 bob" d="M88 18a6 6 0 1 1 8 6v5"/><circle class="f2 blink" cx="96" cy="36" r="2.4"/><circle class="fc blink" style="--d:2" cx="20" cy="18" r="3"/>',
  host() {
    if (teams().length < 2)
      return '<p class="banner info" style="margin-top:var(--space-md)">要先分隊（設定 → 隊伍）。</p>';
    const m = st();
    const s = state(m);
    const r = rnd(m);
    const t = tm(m);
    const busyNow = s === 'cd' || s === 'run';
    if (S.drafts.bank === undefined) S.drafts.bank = m.extra || '';
    let h = `<p class="sub">第 ${r} 回合・輪到</p><div class="seg">${teams()
      .map(
        (x) =>
          `<button class="btn sm tc${x.o}" data-act="mmTeam" data-key="${x.id}" aria-pressed="${t === x.id}"${
            busyNow ? ' disabled' : ''
          }>${shape(x.o)}${esc(x.n)}${
            res(m)[`${r}_${x.id}`] !== undefined ? ` ${res(m)[`${r}_${x.id}`]}` : ''
          }</button>`,
      )
      .join('')}</div>`;
    if (s === 'idle')
      h += `<div class="acts"><button class="btn go big-go" data-act="mmStart">開始 ${clock(ms(m))}</button></div>`;
    else if (s === 'end') {
      const nt = nextTeam(m, r);
      h += `<div class="big-host"><p class="t">時間到</p><p class="q">答對 ${m.n || 0} 題</p></div><div class="acts">${
        nt
          ? `<button class="btn go" data-act="mmNext" data-key="${nt}">好，換${esc(teamName(nt))}</button>`
          : '<button class="btn go" data-act="mmRound" data-d="1">下一回合</button>'
      }${askBtn('mmRedo', '這隊重來', '確定重來')}</div>`;
    } else
      h += `<div class="big-host"><p class="t" id="mm-host-time">${
        s === 'cd' ? '準備' : clock(left(m))
      }</p><p class="q">${esc(m.cur || '')}</p><p>答對 ${m.n || 0}・Pass ${
        m.p || 0
      }</p></div><button class="btn go big-go" data-act="mmRight"${
        s === 'run' ? '' : ' disabled'
      }>答對・下一題</button><div class="acts"><button class="btn" data-act="mmPass"${
        s === 'run' ? '' : ' disabled'
      }>Pass</button>${askBtn('mmEnd', '提早結束', '確定結束')}</div>`;
    if (!busyNow)
      h += `<p class="sub">時間</p><div class="seg">${LENS.map(
        (v) =>
          `<button class="btn sm" data-act="mmLen" data-d="${v}" aria-pressed="${ms(m) === v * 1000}">${clock(
            v * 1000,
          )}</button>`,
      ).join('')}</div>`;
    h += `<div class="mm-host-table">${table(
      m,
    )}</div><div class="acts"><button class="btn sm" data-act="mmRound" data-d="-1"${
      r <= 1 || busyNow ? ' disabled' : ''
    }>上一回合</button><button class="btn sm" data-act="mmRound" data-d="1"${
      busyNow ? ' disabled' : ''
    }>下一回合</button>${askBtn('mmReset', '全部重來', '確定全部重來', '', 'sm')}</div>`;
    return `${
      h
    }<form data-form="mmBank"><label class="fld" style="margin-top:var(--space-md)"><span>自己加題目 <span class="soft small">共 ${
      bank().length
    } 題</span></span><textarea data-draft="bank" maxlength="3000" placeholder="用空白或換行隔開"></textarea></label><div class="acts"><button class="btn">存題目</button></div></form>`;
  },
  tv() {
    view = '';
    last = null;
    return '<div class="fc-page mm"><p class="mm-top"></p><div class="mm-main"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.mm');
    if (!page) return;
    const m = st();
    const s = state(m);
    const r = rnd(m);
    const t = tm(m);
    const tt = team(t);
    const top = `<span>第 ${r} 回合</span>${
      (tt && s !== 'idle') || (tt && !done(m, r))
        ? `<span class="chip tc${tt.o}">${shape(tt.o)}${esc(tt.n)}</span>`
        : ''
    }`;
    const $top = page.querySelector('.mm-top');
    if ($top.innerHTML !== top) $top.innerHTML = top;
    const digit = s === 'cd' ? Math.ceil((CD - (sNow() - m.st)) / 1000) : 0;
    const k =
      s === 'idle'
        ? `idle:${r}${t}${JSON.stringify(res(m))}`
        : s === 'cd'
          ? `cd:${digit}`
          : s === 'run'
            ? `run:${m.cur}:${m.n || 0}`
            : `end:${m.n || 0}${done(m, r)}`;
    const main = page.querySelector('.mm-main');
    const was = view;
    if (k !== view) {
      view = k;
      main.innerHTML =
        s === 'idle'
          ? (done(m, r)
              ? `<p class="mm-say">${winText(m, r)}</p>`
              : `<p class="mm-say">${
                  tt ? `<span class="chip tc${tt.o}">${shape(tt.o)}${esc(tt.n)}</span>` : ''
                }</p><p class="mm-n">準備好了嗎？</p>`) + table(m)
          : s === 'cd'
            ? `<p class="mm-big">${digit}</p>`
            : s === 'run'
              ? `<p class="mm-time"></p><p class="mm-q" style="--fit:${fit(m.cur || '')}">${esc(
                  m.cur || '',
                )}</p><p class="mm-n">答對 <b>${m.n || 0}</b></p>`
              : `<p class="mm-say">時間到！</p><p class="mm-n">答對 <b>${m.n || 0}</b> 題</p>`;
    }
    const sec = s === 'run' ? Math.ceil(left(m) / 1000) : 0;
    if (s === 'run') {
      const el = main.querySelector('.mm-time');
      if (el) {
        el.textContent = clock(left(m));
        el.classList.toggle('hurry', sec <= 10);
      }
    }
    if (last) {
      if (s === 'cd' && k !== was) Sfx.play('tap');
      else if (s === 'run' && last.s === 'cd') Sfx.play('whoosh');
      else if (s === 'run' && last.s === 'run') {
        if ((m.n || 0) > last.n) Sfx.play('ok');
        else if ((m.p || 0) > last.p) Sfx.play('jump');
        if (sec !== last.sec && sec <= 5 && sec > 0) Sfx.play('tap', 0.6);
      } else if (s === 'end' && last.s === 'run') Sfx.play('bell');
      else if (s === 'idle' && done(m, r) && k !== was && last.s !== 'idle') Sfx.play('fanfare');
    }
    last = { s, n: m.n || 0, p: m.p || 0, sec };
  },
};

const mt = (fn) => tx('play/mime', fn);
const withRes = (m) => (state(m) === 'end' ? { ...m, res: { ...res(m), [`${rnd(m)}_${tm(m)}`]: m.n || 0 } } : m);

const nextQ = (m) => {
  const k = (m.k === undefined ? -1 : m.k) + 1;
  return { k, cur: qAt(m.seed, k) };
};

Object.assign(APP_ACT, {
  mmTeam: (d) =>
    mt((m) => (['idle', 'end'].includes(state(m)) ? { ...withRes(m), tm: d.key, st: 0, en: null } : undefined)),
  mmStart: () =>
    mt((m) => {
      if (state(m) !== 'idle') return undefined;
      const seed = m.seed || 1 + Math.floor(Math.random() * 2e9);
      return { ...m, tm: tm(m), seed, ...nextQ({ ...m, seed }), st: sNow(), en: null, n: 0, p: 0 };
    }),
  mmRight: () => mt((m) => (state(m) === 'run' ? { ...m, ...nextQ(m), n: (m.n || 0) + 1 } : undefined)),
  mmPass: () => mt((m) => (state(m) === 'run' ? { ...m, ...nextQ(m), p: (m.p || 0) + 1 } : undefined)),
  mmNext: (d) => mt((m) => (state(m) === 'end' ? { ...withRes(m), st: 0, en: null, tm: d.key } : undefined)),
  mmLen: (d) => mt((m) => (['idle', 'end'].includes(state(m)) ? { ...m, len: Number(d.d) } : undefined)),
  mmRound: (d) =>
    mt((m) =>
      ['idle', 'end'].includes(state(m))
        ? { ...withRes(m), r: Math.max(1, rnd(m) + Number(d.d)), st: 0, en: null, tm: order()[0] }
        : undefined,
    ),
});

Object.assign(sure, {
  mmEnd: () => mt((m) => (m.st && !m.en ? { ...m, en: sNow() } : undefined)),
  mmRedo: () =>
    mt((m) => {
      const x = { ...res(m) };
      delete x[`${rnd(m)}_${tm(m)}`];
      return { ...m, res: x, st: 0, en: null };
    }),
  mmReset: () =>
    mt((m) => {
      const keep = {};
      if (m.extra) keep.extra = m.extra;
      if (m.len) keep.len = m.len;
      return keep;
    }),
});

APP_FORM.mmBank = async () => {
  await write({ 'play/mime/extra': (S.drafts.bank || '').trim().slice(0, 3000) }, '已存題目');
};

// 計時：投影每 0.2 秒更新；主持人那台時間到了把答對數記下來
let hostSt = '';
let saving = false;
whilePlaying('mime', 200, () => {
  if (role() !== 'host') return;
  const m = st();
  const s = state(m);
  const el = $('mm-host-time');
  if (el && s === 'run') el.textContent = clock(left(m));
  if (s !== hostSt) {
    hostSt = s;
    if (S.tab === 'game') refresh();
  }
  const kk = `${rnd(m)}_${tm(m)}`;
  if (s === 'end' && res(m)[kk] !== (m.n || 0) && !saving && S.online) {
    saving = true;
    update(ref(db, `${base()}/play/mime/res`), { [kk]: m.n || 0 })
      .catch((e) => console.error('mime res', e))
      .finally(() => {
        saving = false;
      });
  }
});
