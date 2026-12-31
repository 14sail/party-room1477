// 投影。focus = {p, t, x?, pull?}：電視一直顯示它；玩家手機在 pull 時被拉過去（點叉叉可以離開）；主持人按「我也看」才看
import { $focus, $pop } from './page.js';
import { esc, fit } from '../shared/util.js';
import { BARS, ICON } from '../shared/icons.js';
import { artOf, avOf, shape, teamsFit } from './look.js';
import { qrSvg } from '../shared/qr.js';
import { Sfx } from './sound.js';
import { S } from './state.js';
import { cur, fc, hasTeams, info, myPid, playerUrl, players, ranked, rankedTeams, role, team, teams } from './data.js';
import { curApp, curItem, curMode, isScreen } from './catalog.js';
import { giftFocus } from './gift.js';
import { drawDone, drawFocus, drawSound } from './draw.js';

let fcShown = '';
let fcUpd = null;

// 玩家手機有自己的遊戲畫面，投影就不蓋住：手機遊戲、接電視時的狀態頁、借手機當電視的遊戲
const ownView = () => {
  const a = curApp();
  return !!a && (!!a.phone || (info().tv ? !!a.watch : !!a.screen));
};

function focusMode() {
  if (!S.room || S.phase !== 'in') return '';
  const f = fc();
  const r = role();
  if (r === 'tv') return f ? 'show' : 'idle';
  if (isScreen()) return 'screen'; // 沒電視，借這支手機當電視：一直放遊戲畫面
  if (!f) return '';
  if (r === 'host') return S.preview ? 'show' : '';
  if (
    r === 'player' &&
    myPid() &&
    (f.pull || !info().tv) &&
    String(f.t) !== S.leftFocus &&
    !(f.p === 'game' && ownView()) &&
    !(f.p === 'draw' && $focus.hidden && drawDone()) // 演完才選名字、重新整理的，不用再看結果
  )
    return 'show'; // 要用手機操作的遊戲不蓋住，玩家直接在遊戲分頁玩
  return '';
}

function focusKey(f) {
  const c = cur();
  return `${f.p}:${f.t}${(f.p === 'intro' || f.p === 'game') && c ? `:${c.g}:${c.t}:${curMode()}` : ''}`;
}

// 電視整頁換色；主持人只換投影預覽那一層；玩家一律不換
function applyTheme() {
  const th = S.room ? info().theme || '' : '';
  const r = role();
  const put = (el, on) => {
    if (on && th) el.dataset.theme = th;
    else delete el.dataset.theme;
  };
  put(document.documentElement, r === 'tv');
  put($focus, r === 'tv' || r === 'host');
  put($pop, r === 'tv' || r === 'host');
}

export function renderFocus() {
  applyTheme();
  drawSound();
  const m = focusMode();
  if (!m) {
    if (!$focus.hidden) {
      $focus.hidden = true;
      $focus.innerHTML = '';
      fcShown = '';
      fcUpd = null;
    }
    return;
  }
  // 沒投影：有人進來了就放排行榜，還沒有人就放入場 QR
  let f =
    m === 'idle'
      ? { p: players().some((p) => p.by && !((S.room.hosts || {})[p.by] || {}).play) ? 'board' : 'qr', t: 0 }
      : m === 'screen'
        ? { p: 'game', t: 'screen' }
        : fc();
  // 分隊動畫不打斷；下一題已經開始也不看了，不然蓋住倒數和題目
  const busy = f.p === 'game' && curApp() && curApp().idle && !curApp().idle();
  if (S.peek && !busy && f.p !== 'board' && f.p !== 'draw') f = { p: 'board', t: 'peek' };
  const k = focusKey(f) + (role() === 'tv' ? '' : ':x');
  if (k !== fcShown) {
    const back = fcShown.startsWith('board:peek'); // 從計分榜跳回來，不要再放一次開場音效
    fcShown = k;
    fcUpd = null;
    timers.forEach(clearTimeout);
    timers = [];
    const built = buildFocus(f);
    $focus.innerHTML =
      BARS +
      built.html +
      BARS +
      (role() === 'tv' || m === 'screen'
        ? ''
        : `<button class="btn fc-close" data-fc="close" aria-label="離開">${ICON.x}</button>`);
    fcUpd = built.update || null;
    $focus.hidden = false;
    if (role() !== 'tv') $focus.focus({ preventScroll: true });
    if (built.sound && !back) built.sound();
  }
  if (fcUpd) fcUpd();
}

// 字型慢慢載進來，字寬會變，量過的要重量
export const sized = () =>
  `${innerWidth}x${innerHeight}:${[...document.fonts].filter((x) => x.status === 'loaded').length}`;
document.fonts.addEventListener('loadingdone', () => {
  if (fcUpd) fcUpd();
});

let timers = [];
export const later = (ms, fn) => timers.push(setTimeout(fn, ms));

function buildFocus(f) {
  if (f.p === 'qr')
    return {
      html: '<div class="fc-page fc-qr"></div>',
      update() {
        const page = $focus.querySelector('.fc-qr');
        const u = playerUrl();
        const k = `${u}|${info().name}|${players().filter((p) => p.by).length}`;
        if (page.dataset.k === k) return;
        page.dataset.k = k;
        page.innerHTML = `${u ? qrSvg(u, '入場 QR code') : ''}<div class="side"><p class="fc-title">${esc(
          info().name || '',
        )}</p><p class="fc-big">${u ? '掃描加入' : '等主持人開場'}</p><p class="fc-sub">${
          players().filter((p) => p.by).length
        } / ${players().length} 人到了</p></div>`;
      },
    };
  if (f.p === 'text')
    return {
      html: '<div class="fc-page"><div class="fc-text"><span></span></div></div>',
      update() {
        const box = $focus.querySelector('.fc-text');
        const el = box.firstChild;
        const t = (fc() || {}).x || '';
        if (el.textContent !== t) {
          el.textContent = t;
          box.classList.toggle('empty', !t.trim());
        }
        const longest = Math.max(1, ...t.split('\n').map((s) => [...s].length));
        let size = Math.min(innerHeight * 0.28, Math.max(innerWidth * 0.12, (box.clientWidth * 0.92) / longest));
        el.style.fontSize = `${size}px`;
        while (size > 14 && el.offsetHeight > box.clientHeight) {
          size *= 0.9;
          el.style.fontSize = `${size}px`;
        }
      },
    };
  if (f.p === 'board')
    return {
      html: '<div class="fc-page fb"></div>',
      update() {
        $focus.querySelector('.fb').innerHTML = boardFocusHtml();
      },
    };
  if (f.p === 'gift')
    return {
      html: '<div class="fc-page fg"><p class="fc-title">交換禮物</p><div class="fg-body" style="flex:1;width:100%;display:flex;min-height:0"></div></div>',
      update: giftFocus,
    };
  if (f.p === 'draw') return drawFocus();
  const it = curItem();
  if (!it) return { html: '<div class="fc-page"><p class="fc-big">等一下</p></div>' };
  if (f.p === 'intro') {
    const end = 1.4 + it.lines.length * 2 + 0.4;
    return {
      html: `<div class="fc-page gi" style="--end:${end}s"><div class="gi-head">${artOf(
        it,
      )}<h2 class="gi-name" style="--fit:${+fit(it.name) + 2}">${esc(it.name)}</h2></div>${
        it.sizes ? `<p class="gi-mode">${esc(it.sizes)}</p>` : ''
      }<ol class="gi-lines">${it.lines
        .map((t, i) => `<li style="--i:${i}"><b>${i + 1}</b><span>${esc(t)}</span></li>`)
        .join('')}</ol><i class="gi-bar" aria-hidden="true"></i></div>`,
      sound() {
        Sfx.play('whoosh');
        it.lines.forEach((_, i) => later(1400 + i * 2000, () => Sfx.play('tap', 0.7)));
      },
    };
  }
  const app = curApp();
  if (app) return { html: app.tv(), update: () => app.update(), sound: app.sound };
  return {
    html: `<div class="fc-page"><h2 class="gi-name" style="--fit:${fit(it.name)}">${esc(
      it.name,
    )}</h2><div class="fc-mini" style="width:100%"></div></div>`,
    update() {
      const el = $focus.querySelector('.fc-mini');
      if (el) el.innerHTML = hasTeams() ? teamsFocusHtml() : '';
    },
  };
}

const teamsFocusHtml = () =>
  `<div class="fb-teams" style="--n:${teams().length};${teamsFit()}">${rankedTeams()
    .map(
      (t) =>
        `<div class="fb-team tc${t.o}${t.lead ? ' lead' : ''}"><p class="tn">${shape(t.o)}<span class="cut">${esc(
          t.n,
        )}</span></p><p class="score">${t.s}</p></div>`,
    )
    .join('')}</div>`;

function boardFocusHtml() {
  const list = ranked();
  const n = list.length;
  const cols = innerWidth < innerHeight ? 1 : n > 20 ? 3 : n > 8 ? 2 : 1;
  const rows = Math.max(4, Math.ceil(n / cols));
  const top = n > 1 && list[0].s !== list[n - 1].s ? list[0].s : null;
  return `${hasTeams() ? teamsFocusHtml() : '<p class="fc-title">計分榜</p>'}<ol class="fb-list" style="--cols:${cols};--rows:${rows}">${list
    .map((p) => {
      const t = team(p.team);
      return `<li class="${p.s === top ? 'lead' : ''}"><span class="rk">${p.rank}</span><span class="nm">${
        t ? `<span class="tc${t.o}">${shape(t.o)}</span>` : ''
      }${avOf(p.id)}<span class="cut">${esc(p.n)}</span></span><span class="sc">${p.s}</span></li>`;
    })
    .join('')}</ol>`;
}

addEventListener('resize', () => {
  if (fcUpd) fcUpd();
});
