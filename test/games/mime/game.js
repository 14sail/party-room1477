// 手忙腳亂：每回合每隊（不分隊就每個人）輪流比，計時，主持人按答對／Pass。
// 沒接電視時借一支手機當電視：play/mime 的 who 是那台裝置、scr 是玩家、ready 是點過開始、want 是點了就直接開始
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
  canPeek,
  curItem,
  db,
  info,
  isScreen,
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
  sure,
  team,
  teamPlay,
  teams,
  tx,
  whilePlaying,
} from '../../room/api.js';

import about from './info.js';
import { clock, esc, fit } from '../../shared/util.js';
import { WORDS } from '../../shared/words.js';

const CD = 3000;
const LENS = [60, 90, 120, 180, 300];
const st = () => plays().mime || {};
const ms = (m) => (m.len || 180) * 1000;
// 輪到的順序：沒有人的隊跳過；都還沒分人就照隊伍排。不分隊時一人一隊
const order = () => {
  const some = teams().filter((t) => members(t.id).length);
  return (!teamPlay() ? players() : some.length ? some : teams()).map((x) => x.id);
};
// 計時中上場的人被刪掉，也不能算到別人頭上
const tm = (m) => (m.tm && (m.st || order().includes(m.tm)) ? m.tm : order()[0] || '');
const rnd = (m) => m.r || 1;
// 這一回合誰上場：隊伍玩照出場順序輪流，個人玩就是他自己
const actor = (m, id) => {
  if (!teamPlay()) return id;
  const l = members(id);
  return l.length ? l[(rnd(m) - 1) % l.length].id : '';
};

function state(m) {
  if (!m.st) return 'idle';
  const t = sNow() - m.st;
  return t < CD ? 'cd' : m.en || t >= CD + ms(m) ? 'end' : 'run';
}

const busy = (m) => ['cd', 'run'].includes(state(m));
const endAt = (m) => m.en || m.st + CD + ms(m);
// 時間剛到的那一下多半是還在按「答對」：同一個位置的「換下一個」先停用 1 秒
const justEnded = (m) => state(m) === 'end' && sNow() - endAt(m) < 1000;
const left = (m) => Math.max(0, CD + ms(m) - (sNow() - m.st));
const wordsOf = (t) => (t || '').split(/[\s,，、]+/).filter(Boolean);
const bank = () => [...new Set(WORDS.concat(wordsOf(st().extra)))];
let bankWas; // 題目欄上次跟資料庫一樣時的字：還是一樣就是沒在改，跟著資料庫更新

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
const got = (m, r, id) => res(m)[`${r}_${id}`];
const done = (m, r) => order().length > 0 && order().every((t) => got(m, r, t) !== undefined);
const nextSide = (m, r) => order().find((t) => got(m, r, t) === undefined && t !== m.tm) || '';
const winners = (m, r) => {
  const top = Math.max(...order().map((t) => got(m, r, t)));
  return order().filter((t) => got(m, r, t) === top);
};

// 成績：隊伍玩一列一回合，個人玩列這一回合最好的幾名。max 是最多幾列
function table(m, max) {
  let rows = [];
  if (teamPlay()) {
    const last = Math.max(rnd(m), ...Object.keys(res(m)).map((k) => parseInt(k, 10) || 0));
    for (let r = 1; r <= last; r++) {
      if (order().every((t) => got(m, r, t) === undefined)) continue;
      const win = done(m, r) ? winners(m, r) : [];
      rows.push(
        `<li><span>第 ${r} 回合</span>${order()
          .map((t) => `<span class="${win.includes(t) ? 'w' : ''}">${esc(sideName(t))} ${got(m, r, t) ?? '—'}</span>`)
          .join('')}</li>`,
      );
    }
    rows = rows.slice(-max);
  } else {
    const r = rnd(m);
    const win = done(m, r) ? winners(m, r) : [];
    rows = order()
      .filter((t) => got(m, r, t) !== undefined)
      .sort((a, b) => got(m, r, b) - got(m, r, a))
      .slice(0, max)
      .map(
        (t) =>
          `<li class="${win.includes(t) ? 'w' : ''}"><span>${esc(nameOf(t))}</span><span>${got(m, r, t)}</span></li>`,
      );
  }
  return rows.length ? `<ol class="mm-table${teamPlay() ? '' : ' solo'}">${rows.join('')}</ol>` : '';
}

// 分出勝負：先讓「時間到」留一下
const isWon = (m, s) => done(m, rnd(m)) && (s === 'idle' || (s === 'end' && sNow() - endAt(m) > 2000));
const digitOf = (m, s) => (s === 'cd' ? Math.ceil((CD - (sNow() - m.st)) / 1000) : 0);

const winText = (m, r) => {
  const w = winners(m, r);
  return w.length > 1 ? '平手！' : `${esc(sideName(w[0]))} 贏！`;
};

// 哪一隊、誰上場
const chip = (id) => {
  const t = teamPlay() && team(id);
  return t ? `<span class="chip tc${t.o}">${shape(t.o)}${esc(t.n)}</span>` : '';
};
const onStage = (m) => {
  const id = tm(m);
  const who = nameOf(actor(m, id));
  return `${chip(id)}${who ? `<span>${esc(who)} 上場</span>` : ''}`;
};

// ---- 沒電視：借一支手機 ----
let pick = ''; // 主持人正在選手機：start 選好就開始、swap 只是換
const phones = () => players().filter((p) => p.by && p.by !== S.uid);
// 沒有別人用手機進來：只主持的人自己看題目，直接開始
const hasScreen = (m) => info().tv || !!(m.who && m.ready) || (canPeek() && !phones().length);

function screenAsk(m) {
  const wait = m.who && !m.ready;
  if (info().tv || (!wait && !pick)) return '';
  const list = phones();
  return `<div class="mm-ask"><p class="banner info">${
    wait && !pick ? `等${esc(nameOf(m.scr))}的手機點開始` : '用誰的手機當電視？'
  }</p>${wait && !pick ? '<p class="sub">換一支</p>' : ''}${
    list.length
      ? `<div class="picks">${list
          .map(
            (p) =>
              `<button class="btn" data-act="mmScreen" data-id="${esc(p.id)}" aria-pressed="${p.by === m.who}">${esc(
                p.n,
              )}</button>`,
          )
          .join('')}</div>`
      : '<p class="soft">要再一支手機進來</p>'
  }</div>`;
}

// 點名字換誰上場
const picksHtml = (m) =>
  `<div class="picks">${order()
    .map((id) => {
      const x = teamPlay() ? team(id) : null;
      return `<button class="btn${x ? ` tc${x.o}` : ''}" data-act="mmTeam" data-key="${esc(id)}" aria-pressed="${
        tm(m) === id
      }">${x ? shape(x.o) : ''}${esc(sideName(id))} ${got(m, rnd(m), id) ?? ''}</button>`;
    })
    .join('')}</div>`;

// 少用的按鈕
function actsHtml(m) {
  const r = rnd(m);
  let h = '<div class="acts">';
  if (busy(m)) h += askBtn('mmEnd', '提早結束', '確定結束', '', 'sm');
  else {
    if (state(m) === 'end' || got(m, r, tm(m)) !== undefined)
      h += askBtn('mmRedo', teamPlay() ? '這隊重來' : '這個人重來', '確定重來', '', 'sm');
    h += `<button class="btn sm" data-act="mmRound" data-d="-1"${r <= 1 ? ' disabled' : ''}>上一回合</button>`;
    if (APPS.mime.next().act !== 'mmRound')
      h += '<button class="btn sm" data-act="mmRound" data-d="1">下一回合</button>';
    h += askBtn('mmReset', '全部重來', '確定全部重來', '', 'sm');
  }
  if (!info().tv) h += `<button class="btn sm" data-act="mmSwap" aria-pressed="${pick === 'swap'}">換手機</button>`;
  return `${h}</div>`;
}

const timeText = (m) => ({ cd: '準備', run: clock(left(m)), end: '時間到' })[state(m)];

let view = '';
APPS.mime = {
  ...about,
  go: ['mmStart'], // 按了這些，電視就切到遊戲畫面
  keep: ['extra'], // 主持人自己設的，重開一局也留著
  art: '<circle cx="54" cy="24" r="10"/><path d="M54 34v26M54 60l-11 20M54 60l11 20"/><path class="wave" style="--o:54px 42px" d="M54 42l-20-10"/><path class="wave" style="--o:54px 42px;--d:1" d="M54 42l20-10"/><path class="a2 bob" d="M88 18a6 6 0 1 1 8 6v5"/><circle class="f2 blink" cx="96" cy="36" r="2.4"/><circle class="fc blink" style="--d:2" cx="20" cy="18" r="3"/>',
  screen: true, // 沒接電視就借一支手機
  onScreen: (on) =>
    mt((m) => {
      if (m.who !== S.uid) return undefined;
      if (!on) return { ...m, ready: null };
      const x = { ...m, ready: true, want: null };
      return m.want && state(m) === 'idle' ? begin(x) : x;
    }),
  onRoom() {
    if ((curItem() || {}).app !== 'mime') pick = '';
  },
  next() {
    const m = st();
    const s = state(m);
    const r = rnd(m);
    if (!order().length) return null;
    if (busy(m)) {
      const disabled = s === 'cd';
      return {
        act: 'mmRight',
        label: '答對',
        disabled,
        tip: disabled ? '準備，倒數中' : '猜對就按「答對」',
        alt: { act: 'mmPass', label: 'Pass', disabled },
      };
    }
    const disabled = justEnded(m);
    const tip = disabled ? '時間到' : '';
    const to = s === 'end' ? nextSide(m, r) : '';
    if (to) return { act: 'mmNext', d: to, label: `換${sideName(to)}`, disabled, tip };
    if (s === 'end' || done(m, r)) return { act: 'mmRound', d: 1, label: '下一回合', disabled, tip };
    const need = !hasScreen(m);
    return {
      act: 'mmStart',
      label: `開始 ${clock(ms(m))}`,
      disabled: need && !!(pick || m.who),
      tip: !need
        ? ''
        : !phones().length
          ? '要再一支手機進來'
          : m.who && !pick
            ? '等那支手機點開始'
            : pick
              ? '選誰的手機當電視'
              : '',
    };
  },
  idle() {
    const m = st();
    const r = rnd(m);
    return !busy(m) && (done(m, r) || (state(m) === 'idle' && order().every((t) => got(m, r, t) === undefined)));
  },
  setup() {
    const m = st();
    if (S.drafts.bank === bankWas) S.drafts.bank = bankWas = m.extra || '';
    return `<p class="sub">時間</p><div class="seg">${LENS.map(
      (v) =>
        `<button class="btn sm" data-act="mmLen" data-d="${v}" aria-pressed="${ms(m) === v * 1000}">${clock(
          v * 1000,
        )}</button>`,
    ).join(
      '',
    )}</div><form data-form="mmBank"><label class="fld" style="margin-top:var(--space-md)"><span>自己加題目 <span class="soft small">共 ${
      bank().length
    } 題</span></span><textarea data-draft="bank" maxlength="3000" placeholder="用空白或換行隔開"></textarea></label><div class="acts"><button class="btn">存題目</button></div></form>`;
  },
  result() {
    const m = st();
    const r = rnd(m);
    if (busy(m) || !done(m, r)) return null;
    const w = winners(m, r);
    const round = `mime:${m.seed}:${teamPlay() ? 't' : 'p'}${r}:`;
    return {
      key: round + order().map((t) => got(m, r, t)),
      round,
      p: w.map((t) => actor(m, t)).filter(Boolean),
      t: teamPlay() ? w : [],
    };
  },
  // 換誰上場、重來、換手機
  more() {
    const m = st();
    return (busy(m) ? '' : picksHtml(m)) + actsHtml(m);
  },
  host() {
    if (!order().length) return '<p class="banner info">先到設定加名單</p>';
    const m = st();
    const s = state(m);
    let h = `${screenAsk(m)}<p class="sub">第 ${rnd(m)} 回合・輪到</p>${busy(m) ? '' : picksHtml(m)}`;
    h += `<p class="turn mm-stage">${onStage(m)}</p>`;
    if (s !== 'idle')
      h += `<div class="big-host"><p class="t mm-live">${timeText(m)}</p>${
        busy(m) && canPeek() ? `<p class="q">${esc(m.cur || '')}</p>` : ''
      }<p>答對 ${m.n || 0} 題・Pass ${m.p || 0}</p></div>`;
    // 個人玩的成績已經寫在上面的名字旁邊
    if (!busy(m) && teamPlay()) h += `<div class="mm-host-table">${table(m, 99)}</div>`;
    return h + actsHtml(m);
  },
  // 玩家（和下場玩的主持人）手機：不能有題目
  watch() {
    const m = st();
    const s = state(m);
    if (!order().length) return '';
    const mine = actor(m, tm(m)) === myPid();
    return `${role() === 'host' ? screenAsk(m) : ''}<p class="sub">第 ${rnd(m)} 回合</p><p class="turn mm-stage${
      mine ? ' me' : ''
    }">${onStage(m)}</p>${
      s === 'idle'
        ? ''
        : `<div class="big-host"><p class="t mm-live">${timeText(m)}</p><p>答對 ${m.n || 0} 題</p></div>`
    }${busy(m) ? '' : table(m, 5)}`;
  },
  tv() {
    view = '';
    return '<div class="fc-page mm"><p class="mm-top"></p><div class="mm-main"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.mm');
    if (!page) return;
    const m = st();
    const s = state(m);
    const r = rnd(m);
    const won = isWon(m, s);
    const seeQ = role() === 'tv' || isScreen() || canPeek(); // 玩家手機跟著看投影時不能有題目
    const top = `<span>第 ${r} 回合</span>${won ? '' : onStage(m)}`;
    const $top = page.querySelector('.mm-top');
    if ($top.innerHTML !== top) $top.innerHTML = top;
    const digit = digitOf(m, s);
    const k =
      s === 'idle'
        ? `idle:${top}${JSON.stringify(res(m))}`
        : s === 'cd'
          ? `cd:${digit}`
          : s === 'run'
            ? `run:${m.cur}:${m.n || 0}`
            : `end:${m.n || 0}${won}`;
    const main = page.querySelector('.mm-main');
    if (k !== view) {
      view = k;
      main.innerHTML = won
        ? `<p class="mm-say">${winText(m, r)}</p>${table(m, 5)}`
        : s === 'idle'
          ? `<p class="mm-say">${chip(tm(m)) || esc(sideName(tm(m)))}</p><p class="mm-n">準備好了嗎？</p>${table(m, 5)}`
          : s === 'cd'
            ? `<p class="mm-big">${digit}</p>`
            : s === 'run'
              ? `<p class="mm-time"></p>${
                  seeQ ? `<p class="mm-q" style="--fit:${fit(m.cur || '')}">${esc(m.cur || '')}</p>` : ''
                }<p class="mm-n">答對 <b>${m.n || 0}</b></p>`
              : `<p class="mm-say">時間到！</p><p class="mm-n">答對 <b>${m.n || 0}</b> 題</p>`;
    }
    if (s === 'run') {
      const el = main.querySelector('.mm-time');
      if (el) {
        el.textContent = clock(left(m));
        el.classList.toggle('hurry', left(m) <= 10000);
      }
    }
  },
};

// 聲音：跟著階段走，切到一半才進來的不補播
let heard = null;
function listen(m, s) {
  const now = {
    s,
    won: isWon(m, s),
    digit: digitOf(m, s),
    n: m.n || 0,
    p: m.p || 0,
    sec: s === 'run' ? Math.ceil(left(m) / 1000) : 0,
  };
  const was = heard;
  heard = now;
  if (!was || (role() === 'tv' && !$focus.querySelector('.mm'))) return;
  if (s === 'cd' && now.digit !== was.digit) Sfx.play('tap');
  else if (s === 'run' && was.s === 'cd') Sfx.play('whoosh');
  else if (s === 'run' && was.s === 'run') {
    if (now.n > was.n) Sfx.play('ok');
    else if (now.p > was.p) Sfx.play('jump');
    if (now.sec !== was.sec && now.sec <= 5 && now.sec > 0) Sfx.play('tap', 0.6);
  } else if (s === 'end' && was.s === 'run') Sfx.play('bell');
  else if (now.won && !was.won && was.s !== 'idle') Sfx.play('fanfare');
}

const mt = (fn) => tx('play/mime', fn);
// 記下這一次的答對數；上場的人中途被刪掉就不記，免得算到別人頭上
const withRes = (m) =>
  state(m) === 'end' && order().includes(m.tm) ? { ...m, res: { ...res(m), [`${rnd(m)}_${m.tm}`]: m.n || 0 } } : m;
const nextQ = (m) => {
  const k = (m.k === undefined ? -1 : m.k) + 1;
  return { k, cur: qAt(m.seed, k) };
};

// 答對、Pass：另一支手機同時按了（題號不一樣）或時間剛到，就不算，也不跳錯誤
const hit = (key) => {
  const { k } = st();
  return mt((m) => (state(m) === 'run' && m.k === k ? { ...m, ...nextQ(m), [key]: (m[key] || 0) + 1 } : m));
};

const begin = (m) => {
  const seed = m.seed || 1 + Math.floor(Math.random() * 2e9);
  return { ...m, tm: tm(m), seed, ...nextQ({ ...m, seed }), st: sNow(), en: null, n: 0, p: 0, want: null };
};

Object.assign(APP_ACT, {
  mmTeam: (d) =>
    mt((m) => (['idle', 'end'].includes(state(m)) ? { ...withRes(m), tm: d.key, st: 0, en: null } : undefined)),
  mmStart() {
    if (!hasScreen(st())) {
      pick = 'start';
      // 主持人可能捲在下面的設定，帶他去看問題
      setTimeout(() => {
        const el = document.querySelector('#app .mm-ask');
        if (el) el.scrollIntoView({ block: 'center' });
      });
      return undefined;
    }
    pick = '';
    return mt((m) => (state(m) === 'idle' ? begin(m) : undefined));
  },
  mmSwap() {
    pick = pick ? '' : 'swap';
  },
  mmScreen(d) {
    const p = player(d.id);
    if (!p || !p.by) return undefined;
    const want = pick === 'start' || null;
    pick = '';
    return mt((m) =>
      m.who === p.by && m.ready ? { ...m } : { ...m, who: p.by, scr: p.id, ready: null, want: want || m.want || null },
    );
  },
  mmRight: () => hit('n'),
  mmPass: () => hit('p'),
  mmNext: (d) => mt((m) => (state(m) === 'end' ? { ...withRes(m), st: 0, en: null, tm: d.d } : undefined)),
  mmLen: (d) =>
    mt((m) =>
      ['idle', 'end'].includes(state(m))
        ? { ...m, len: Number(d.d), en: state(m) === 'end' ? endAt(m) : null }
        : undefined,
    ),
  mmRound: (d) =>
    mt((m) => {
      if (busy(m)) return undefined;
      const x = withRes(m);
      const r = Math.max(1, rnd(m) + Number(d.d));
      // 回到比了一半的回合：輪到還沒比的，不要蓋掉已經有的成績
      return { ...x, r, st: 0, en: null, tm: order().find((t) => got(x, r, t) === undefined) || order()[0] };
    }),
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
      if (m.who) Object.assign(keep, { who: m.who, scr: m.scr || null, ready: m.ready || null });
      return keep;
    }),
});

APP_FORM.mmBank = async () => {
  const text = (S.drafts.bank || '').trim();
  const was = wordsOf(bankWas);
  const mine = wordsOf(text);
  let extra;
  const ok = await tx(
    'play/mime',
    (m) => {
      const now = wordsOf(m.extra);
      // 改的時候另一位主持人存過：只加上、拿掉自己改的那幾題
      extra = (
        now.join() === was.join()
          ? text
          : now
              .filter((x) => !was.includes(x) || mine.includes(x))
              .concat(mine.filter((x) => !was.includes(x) && !now.includes(x)))
              .join(' ')
      ).slice(0, 3000);
      return { ...m, extra };
    },
    '已存題目',
  );
  if (ok) S.drafts.bank = bankWas = extra;
};

// 計時：投影每 0.2 秒更新；主持人那台時間到了把答對數記下來
let seen = '';
let saving = false;
whilePlaying('mime', 200, () => {
  const m = st();
  const s = state(m);
  listen(m, s);
  if (s === 'run')
    document.querySelectorAll('#app .mm-live').forEach((el) => {
      el.textContent = clock(left(m));
    });
  const now = s + justEnded(m);
  if (now !== seen) {
    seen = now;
    if (S.tab === 'game') refresh();
  }
  if (role() !== 'host' || m.tm !== tm(m)) return;
  const kk = `${rnd(m)}_${m.tm}`;
  if (s === 'end' && res(m)[kk] !== (m.n || 0) && !saving && S.online && info().open !== false) {
    saving = true;
    update(ref(db, `${base()}/play/mime/res`), { [kk]: m.n || 0 })
      .catch((e) => console.error('mime res', e))
      .finally(() => {
        saving = false;
      });
  }
});
