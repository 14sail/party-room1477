// 所有畫面：首頁、輸入代碼、題庫、按鈕手機、電視畫面，以及每 0.2 秒的更新。
import { ASSETS, $, clock, esc, fit, store } from '../shared/util.js';
import { BARS, ICON, icon } from '../shared/icons.js';
import { MINS, S, alive, clean, cnt, digit, justEnded, left, lines, linkFor, mins, phaseOf } from './state.js';
import { qrSvg } from '../shared/qr.js';
import { Sfx, goBig } from './screen.js';
import { fresh, pool } from './deck.js';

export const $app = $('app');

// 吉祥物：像素小人「青蛙面具」（CC0，game-chars/px/），不放真人角色
const mascot = (cls) =>
  `<span class="frog ${cls}" style="background-image:url(${ASSETS}game-chars/px/MaskFrog.png)" aria-hidden="true"></span>`;
let view = '';

const mast = (title, left, right) =>
  `<header class="mast"><div class="wrap">${left || ''}<h1>${esc(title)}</h1>${right || ''}</div></header>${BARS}`;

const backBtn = (act) =>
  `<button class="btn back" data-act="${act}" aria-label="返回" title="返回">${icon('arrowLeft', 24)}</button>`;

const offBanner = () =>
  S.everOnline && !S.online ? '<p class="banner" role="alert">連線中斷，恢復後會自己接上</p>' : '';

function landing() {
  return (
    `${mast('比手畫腳')}<main class="wrap">${mascot('hero')}<div class="picks">` +
    `<button class="pick" data-act="asTv">${icon('tv', 44)}<b>畫面</b><span>放電視、平板，給比的人看</span></button>` +
    `<button class="pick" data-act="asCtl">${icon('phone', 44)}<b>按鈕</b><span>答對、Pass、計時</span></button>` +
    `</div></main>`
  );
}

function joinView() {
  return (
    `${mast(
      '按鈕',
      backBtn('home'),
    )}<main class="wrap">${offBanner()}<form id="join"><label class="fld"><span>畫面上的代碼</span><input id="code" class="code-in" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" value="${esc(
      clean(store.get('ch-last')),
    )}"></label>${
      S.joinErr ? `<p class="banner" role="alert" style="margin-top:var(--space-md)">${esc(S.joinErr)}</p>` : ''
    }<div class="acts"><button class="btn go full">連上</button></div></form>` +
    `<p class="or">或</p><button class="btn full" data-act="solo">沒有畫面，自己玩</button></main>`
  );
}

function bankView() {
  const n = pool().length;
  const f = fresh().length;
  return (
    `${mast('題庫', backBtn('bankBack'))}<main class="wrap">` +
    `<label class="fld"><span>自己的題目</span><textarea id="own" maxlength="3000" placeholder="用空白或換行隔開">${esc(
      store.get('ch-own') || '',
    )}</textarea></label>` +
    `<label class="chk-row"><input type="checkbox" id="only"${
      store.get('ch-only') === '1' ? ' checked' : ''
    }>只出自己的題目</label>` +
    `<div class="acts"><button class="btn go" data-act="saveBank">存好</button><button class="btn" data-act="resetUsed">出過的再出</button></div>` +
    `<p class="soft small" style="margin-top:var(--space-lg)">共 ${n} 題・還沒出過 ${f} 題</p></main>`
  );
}

function ctlView() {
  if (S.err)
    return `${mast('比手畫腳', backBtn('home'))}<main class="wrap"><p class="banner" role="alert">${esc(
      S.err,
    )}</p></main>`;
  if (!S.loaded) return `${mast('比手畫腳', backBtn('home'))}<main class="wrap"><p class="soft">連線中</p></main>`;
  if (!alive())
    return `${mast('比手畫腳', backBtn('home'))}<main class="wrap"><p class="banner" role="alert">代碼 ${esc(
      S.code,
    )} 已經關掉了</p><div class="acts"><button class="btn go full" data-act="home">回首頁</button></div></main>`;
  const ph = phaseOf(S.g);
  if (ph === 'cd') return `<div class="stage"><div class="cd"><b>${digit(S.g)}</b><p>準備</p></div></div>`;
  if (ph === 'run') {
    const can = lines(S.g).length > 0;
    return (
      `<div class="stage">${offBanner()}<div class="ctl-top"><span class="time js-time">${clock(
        left(S.g),
      )}</span><span class="score">答對<b>${S.g.n || 0}</b></span></div>` +
      `<div class="word" style="--fit:${fit(S.g.cur || '')}"><span>${esc(S.g.cur || '')}</span></div>` +
      `<div class="hits"><button class="btn pass" data-act="hit" data-v="0">${icon(
        'x',
        32,
      )}Pass</button><button class="btn go" data-act="hit" data-v="1">${icon('check', 36)}答對</button></div>` +
      `<div class="minor"><button class="btn sm" data-act="undo"${can ? '' : ' disabled'}>${
        ICON.undo
      }上一題</button><button class="btn sm${S.asking === 'end' ? ' warn' : ''}" data-act="end">${
        S.asking === 'end' ? '確定結束？' : '提早結束'
      }</button></div></div>`
    );
  }
  if (ph === 'end')
    return `${mast(
      '比手畫腳',
      '',
      '<button class="btn sm" data-act="home">離開</button>',
    )}<main class="wrap">${endBody()}<div class="acts" style="margin-top:var(--space-xl)"><button class="btn go big-go" data-act="again"${
      justEnded(S.g) ? ' disabled' : ''
    }>再一局</button></div></main>`;
  const tvOn = cnt('tv') > 0;
  return (
    `${mast(
      '比手畫腳',
      '',
      '<button class="btn sm" data-act="home">離開</button>',
    )}<main class="wrap ctl-idle">${offBanner()}<div class="link-card"><span class="code" aria-label="代碼">${esc(
      S.code,
    )}</span><span><i class="dot${tvOn ? ' on' : ''}"></i>${tvOn ? '畫面已連上' : '沒有畫面'}</span></div>` +
    `<p class="sub">幾分鐘</p><div class="seg" role="group" aria-label="幾分鐘">${MINS.map(
      (m) =>
        `<button class="btn" data-act="min" data-v="${m}" aria-pressed="${mins() === m}">${
          m
        }<small>分</small></button>`,
    ).join('')}</div>` +
    `<button class="btn go big-go" data-act="start">${icon('play', 28)}開始</button>` +
    `<button class="btn full bank-btn" data-act="bank"><span style="display:inline-flex;gap:8px;align-items:center">${
      ICON.list
    }題庫</span><span class="soft">${pool().length} 題 ` +
    `</span></button></main>`
  );
}

function endBody() {
  return `${mascot('half')}<p class="say">${S.g.en ? '結束' : '時間到'}</p><p class="total"><span>答對</span><b>${
    S.g.n || 0
  }</b><span>題</span></p><p class="passes">Pass ${S.g.p || 0} 題</p>`;
}

function tvView() {
  if (S.err)
    return `<div class="tv"><p class="tv-big">${esc(
      S.err,
    )}</p><div class="acts"><button class="btn go" data-act="retryTv">再試一次</button><button class="btn" data-act="home">回首頁</button></div></div>`;
  if (!S.loaded || !alive()) return '<div class="tv"><p class="tv-sub">連線中</p></div>';
  const ph = phaseOf(S.g);
  const foot = `<div class="tv-foot">${
    ph === 'idle' ? '<button class="btn sm" data-act="newCode">換代碼</button>' : ''
  }<button class="btn sm" data-act="home">離開</button></div>`;
  if (ph === 'cd') return `<div class="tv"><p class="tv-cd">${digit(S.g)}</p></div>${foot}`;
  if (ph === 'run')
    return `<div class="tv">${offBanner()}<p class="tv-time js-time">${clock(
      left(S.g),
    )}</p><p class="tv-word" style="--fit:${fit(S.g.cur || '')}">${esc(S.g.cur || '')}</p><p class="tv-n">答對<b>${
      S.g.n || 0
    }</b></p></div>${foot}`;
  if (ph === 'end') return `<div class="tv tv-end">${endBody()}</div>${foot}`;
  if (cnt('c') === 0)
    return `<div class="tv tv-wait">${qrSvg(
      linkFor(S.code),
      '按鈕的 QR code',
    )}<div class="side"><p class="tv-title">比手畫腳</p><p class="tv-big"><span>用手機掃描</span><span>當按鈕</span></p><p class="tv-code">代碼<b>${esc(
      S.code,
    )}</b></p></div>${mascot('tv-mascot')}</div>${foot}`;
  return `<div class="tv">${mascot('half')}<p class="tv-ready">準備好了嗎？</p><p class="tv-sub">按鈕已連上</p><div class="tv-corner"><span>再加一支按鈕<br>代碼 ${esc(
    S.code,
  )}</span>${qrSvg(linkFor(S.code), '按鈕的 QR code')}</div></div>${foot}`;
}

let awakeTimer;
let armTimer;

function wakeUp() {
  if (S.mode !== 'tv') return;
  const b = document.body;
  if (!b.classList.contains('awake')) {
    b.classList.add('awake');
    clearTimeout(armTimer);
    armTimer = setTimeout(() => b.classList.add('armed'), 300);
  }
  clearTimeout(awakeTimer);
  awakeTimer = setTimeout(() => b.classList.remove('awake', 'armed'), 4000);
}

['pointermove', 'pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, wakeUp, { passive: true }));

// 畫面上會變的東西串起來；沒變就不用重畫
function key() {
  if (S.mode === '') return 'land';
  if (S.mode === 'join') return `join|${S.joinErr}`; // 不放連線狀態：網路閃一下不能把打到一半的代碼洗掉
  if (S.mode === 'ctl' && S.sub === 'bank') return 'bank';
  const ph = phaseOf(S.g);
  return [
    S.mode,
    S.err,
    S.loaded,
    alive(),
    ph,
    ph === 'cd' ? digit(S.g) : '',
    justEnded(S.g),
    S.g && S.g.cur,
    S.g && S.g.n,
    S.g && S.g.p,
    S.g && S.g.en,
    cnt('tv'),
    cnt('c'),
    S.online,
    S.asking,
    mins(),
    lines(S.g).length,
  ].join('|');
}

export function render() {
  view = key();
  document.body.dataset.mode = S.mode;
  $app.innerHTML =
    S.mode === ''
      ? landing()
      : S.mode === 'join'
        ? joinView()
        : S.mode === 'ctl'
          ? S.sub === 'bank'
            ? bankView()
            : ctlView()
          : tvView();
  if (S.gate && S.mode === 'tv' && !document.querySelector('.tv-gate')) {
    const el = document.createElement('div');
    el.className = 'tv-gate';
    el.innerHTML = `${icon('tv', 96)}<p>點一下開始</p>`;
    el.addEventListener('click', async () => {
      el.remove();
      S.gate = false;
      await goBig();
    });
    document.body.appendChild(el);
  }
}

// 每 0.2 秒：時間數字直接改；狀態有變才整頁重畫。畫面這台順便出聲
let last = null;

export function tick(force) {
  if (force || key() !== view) render();
  const el = document.querySelector('.js-time');
  const ph = phaseOf(S.g);
  if (el && ph === 'run') {
    const t = clock(left(S.g));
    if (el.textContent !== t) el.textContent = t;
    el.classList.toggle('hurry', left(S.g) <= 10000);
  }
  if (S.mode !== 'tv' || !S.g) {
    last = null;
    return;
  }
  const sec = ph === 'run' ? Math.ceil(left(S.g) / 1000) : 0;
  const dg = ph === 'cd' ? digit(S.g) : 0;
  const n = S.g.n || 0;
  const p = S.g.p || 0;
  if (last) {
    if (ph === 'cd' && dg !== last.dg) Sfx.play('tap');
    else if (ph === 'run' && last.ph === 'cd') Sfx.play('whoosh');
    else if (ph === 'run' && last.ph === 'run') {
      if (n > last.n) Sfx.play('ok');
      else if (p > last.p) Sfx.play('jump');
      if (sec !== last.sec && sec <= 5 && sec > 0) Sfx.play('tap', 0.6);
    } else if (ph === 'end' && last.ph === 'run') Sfx.play(n > 0 ? 'fanfare' : 'bell');
  }
  last = { ph, dg, n, p, sec };
}
