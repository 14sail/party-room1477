// 主持人的遊戲分頁：今天的遊戲、遊戲庫、投影按鈕。下場玩的主持人開了遊戲就是玩家畫面＋底部主持列。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { S } from './state.js';
import { cur, fc, hasTeams, hostPlays, info, myPid, player, players } from './data.js';
import { THEMES } from './look.js';
import { GAMES, MODES, MODE_BTN } from '../games/list.js';
import {
  APPS,
  KIND,
  canCap,
  capOnly,
  curApp,
  curItem,
  curMode,
  itemOf,
  kindOf,
  lineup,
  modesNow,
  needTeams,
  teamPlay,
} from './catalog.js';
import { askBtn } from './render.js';
import { scorePanel, winRow } from './scoring.js';
import { appView, avView, gameTitle, linesHtml, namesHtml } from './me.js';
import { helpBtn } from './sheet.js';

// 下一步：整場最大的一顆按鈕，兩種主持人畫面共用
export function nextBtns(big) {
  const app = curApp();
  const n = app && app.next && !needTeams() ? app.next() : null;
  if (!n) return '';
  const btn = (x, cls) => {
    const hold = hostPlays() && x.hold;
    const asked = hold && S.asking === x.act + (x.id || '') + hold;
    return `<button class="btn ${cls}${asked ? ' warn' : ''}" data-act="${x.act}"${
      x.d === undefined ? '' : ` data-d="${esc(x.d)}"`
    }${x.id ? ` data-id="${esc(x.id)}"` : ''}${hold ? ` data-hold="${esc(hold)}"` : ''}${x.disabled ? ' disabled' : ''}>${esc(
      asked ? hold : x.label,
    )}</button>`;
  };
  return `<div class="next${big ? ' big' : ''}">${btn(n, 'go')}${n.alt ? btn(n.alt, '') : ''}</div>`;
}

// 投影可以放什麼
const castPages = () =>
  [
    ['board', '計分榜'],
    ['qr', '入場 QR'],
    ['text', '白板'],
  ]
    .concat(info().gift ? [['gift', '交換禮物']] : [])
    .concat(
      curItem()
        ? [
            ['intro', '遊戲說明'],
            ['game', '遊戲畫面'],
          ]
        : [],
    );
export const castTitle = () => (info().tv ? '電視' : '投影到手機');
export const castName = () =>
  (castPages()
    .concat([
      ['draw', '隨機分隊'],
      ['gift', '交換禮物'],
    ])
    .find((p) => p[0] === (fc() || {}).p) || [])[1] || '';

function castHtml() {
  return `<section><div class="head"><h2>${info().tv ? '電視顯示' : '投影到手機'}</h2><span class="soft small">${
    fc() ? `正在放：${castName()}` : info().tv ? '沒投影，放排行榜' : '沒在放'
  }</span></div>${castBody()}</section>`;
}

export function castBody() {
  const f = fc();
  let h = `<div class="tvbtns">${castPages()
    .map(
      ([p, t]) => `<button class="btn" data-act="fcGo" data-id="${p}" aria-pressed="${!!f && f.p === p}">${t}</button>`,
    )
    .join('')}</div>`;
  if (info().tv)
    h += `<label class="check" style="margin-top:var(--space-sm)"><input type="checkbox" data-act-change="pull"${
      f && f.pull ? ' checked' : ''
    }${f ? '' : ' disabled'}>玩家手機也跟著看</label>`;
  if (f)
    h +=
      '<div class="acts"><button class="btn" data-act="watch">在我手機看</button><button class="btn warn" data-act="fcEnd">停止投影</button></div>';
  if (f && f.p === 'text')
    h +=
      '<label class="fld" style="margin-top:var(--space-md)"><span>白板的字</span><textarea id="f-board" data-draft="board" maxlength="300" placeholder="打的字大家馬上看到"></textarea></label>';
  return h;
}

const seg = (act, now, list) =>
  `<div class="seg">${list
    .map(
      ([v, t, off]) =>
        `<button class="btn sm" data-act="${act}" data-${act === 'setMode' ? 'id' : 'd'}="${v}" aria-pressed="${
          v === now
        }"${off ? ' disabled' : ''}>${t}</button>`,
    )
    .join('')}</div>`;

const idleNow = (app) => !app || !app.idle || app.idle();

// 遊戲設定：怎麼玩、誰能按、遊戲自己的設定
export function settingsBody(app) {
  const idle = idleNow(app);
  const it = curItem();
  const mode = curMode();
  let h = '';
  if (it.modes.length > 1)
    h += `<p class="sub">怎麼玩</p>${seg(
      'setMode',
      mode,
      it.modes.map((m) => [m, MODE_BTN[m], !idle || !modesNow().includes(m)]),
    )}${hasTeams() || !it.modes.some((m) => m === 'team' || m === 'all') ? '' : '<p class="soft small">分隊後可以選隊伍</p>'}`;
  if (app && app.phone && teamPlay())
    h += `<p class="sub">誰能按</p>${seg('setBy', capOnly() ? 'cap' : 'all', [
      ['all', '全隊', !idle],
      ['cap', '只讓小隊長', !idle || !canCap()],
    ])}${canCap() ? '' : '<p class="soft small">每隊的小隊長都進來才能用</p>'}`;
  if (app && app.setup && idle) h += app.setup();
  return h;
}

// 只主持的人：還沒開始時展開，開始後收起來
function settingsHtml(app) {
  const h = settingsBody(app);
  if (!h) return '';
  const idle = idleNow(app);
  const open = S.setOpen === null ? idle && !(app && app.result && app.result()) : S.setOpen;
  return `<div class="game-set"><button class="lib-head" data-act="setToggle" aria-expanded="${open}"><b>設定</b><span class="soft small">${[
    curItem().modes.length > 1 ? MODE_BTN[curMode()] : '',
    capOnly() ? '只讓小隊長' : '',
  ]
    .filter(Boolean)
    .join('・')}</span><span class="chev">${ICON.up}</span></button>${open ? h : ''}</div>`;
}

// 正在玩的遊戲：狀態、下一步、加分、設定，由上往下就是主持的順序
function gameHtml() {
  const it = curItem();
  const app = curApp();
  const f = fc();
  let h = `<section class="gm"><div class="gm-name"><h2>${esc(it.name)}</h2>${helpBtn()}</div>`;
  h += `<div class="gm-tools"><button class="btn sm" data-act="fcGo" data-id="intro" aria-pressed="${
    !!f && f.p === 'intro'
  }">${ICON.play}${f && f.p === 'intro' ? '重播說明' : '播放說明'}</button><button class="btn sm" data-act="fcGo" data-id="game" aria-pressed="${
    !!f && f.p === 'game'
  }">放遊戲畫面</button>${askBtn('endGame', '結束', '確定結束', '', 'sm')}</div>`;
  if (needTeams())
    return `${h}<p class="banner info">這個遊戲要分隊才能玩</p><div class="acts"><button class="btn go" data-tab="setup">去分隊</button></div></section>`;
  const idle = idleNow(app);
  if (app && !idle) h += tvOffBanner();
  const set = settingsHtml(app);
  h += app ? app.host(curMode()) : '';
  // 還沒開始先看設定；開始後設定收起來，加分直接接在下一步下面
  const before = app && idle && !app.result();
  if (before) h += set;
  h += nextBtns(true);
  h += `<p class="sub">加分</p>${scorePanel()}`;
  return `${h}${before ? '' : set}</section>`;
}

// 設定現在直接放在頁面上（還沒開始）。不在頁面上時才放進「更多」
export const setOnPage = () => {
  const app = curApp();
  return !!app && idleNow(app) && (!!app.setupStays || !app.result());
};

// 主持人也下場玩：玩家畫面，加上還沒開始時的設定、一定要做的操作
function playView() {
  const it = curItem();
  const app = curApp();
  let h = `<section class="play">${gameTitle(it)}`;
  if (needTeams())
    h +=
      '<p class="banner info" style="margin-top:var(--space-sm)">這個遊戲要分隊才能玩</p><div class="acts"><button class="btn" data-tab="setup">去分隊</button></div>';
  else {
    if (app && !idleNow(app)) h += tvOffBanner();
    h += appView(app);
    if (setOnPage()) h += `<div class="game-set">${settingsBody(app)}</div>`;
    if (app && app.must) h += app.must();
  }
  // 還沒開始先看設定，玩法說明收成一行；開始後就不放。實體遊戲沒有設定，說明直接放
  if (!app) h += linesHtml(it);
  else if (setOnPage() && !app.result())
    h += `<div class="game-set"><button class="lib-head" data-act="linesToggle" aria-expanded="${S.linesOpen}"><b>玩法說明</b><span class="chev">${
      ICON.up
    }</span></button>${S.linesOpen ? linesHtml(it) : ''}</div>`;
  return `${h}</section>${hostBar()}`;
}

// 主持列：直接加分、下一步、更多、問號。自己新增的實體遊戲沒有下一步，主要就是加分
const hostBar = () =>
  `<div class="host-bar"><div class="wrap"><b class="host-tag">主持人</b>${winRow()}<div class="host-row">${helpBtn()}${
    curApp()
      ? nextBtns(false)
      : '<div class="next"><button class="btn go" data-act="sheet" data-id="more" data-d="score">加分</button></div>'
  }<button class="btn more-btn" data-act="sheet" data-id="more">更多</button></div></div></div>`;

export function hostGameView() {
  const c = cur();
  const it = curItem();
  const line = lineup();
  const hold = idleNow(curApp()) ? '' : '確定換'; // 玩到一半換遊戲會清掉進度，要按兩下
  let h = '';
  if (it) S.avNew = false;
  if (hostPlays()) {
    const me = myPid();
    if (!me)
      h += `<section class="pick-me"><h2>你是誰？</h2>${
        players().length
          ? namesHtml()
          : '<div class="acts"><button class="btn go" data-tab="setup">到設定加名單</button></div>'
      }</section>`;
    else if (it) return playView();
    else if (S.avNew && !(player(me) || {}).av) return avView();
  }
  if (it) h += gameHtml();
  h += castHtml();

  // 上面是這場要玩的，下面是遊戲庫（按「加入」才排進這場）
  h += `<section><div class="head"><h2>這場的遊戲</h2><span class="soft small">${
    line.length ? `${line.length} 個` : ''
  }</span>${helpBtn()}</div>`;
  if (S.libErr) h += '<p class="banner">讀不到遊戲庫，重新整理再試</p>';
  if (!line.length) h += '<p class="soft">還沒加遊戲，從遊戲庫按「加入」。</p>';
  h += `<ol class="lineup">${line
    .map((k, i) => {
      const g = itemOf(k);
      const on = c && c.g === k;
      const asked = hold && S.asking === `startGame${k}${hold}`;
      return `<li class="item${on ? ' cur' : ''}"><span class="who"><b>${esc(g.name)}</b><span class="soft small">${[
        KIND[kindOf(g)],
      ]
        .concat(g.modes.map((m) => MODES[m]))
        .join('・')}</span></span>${
        on
          ? '<span class="tag on">進行中</span>'
          : `<button class="btn sm ${asked ? 'warn' : 'go'}" data-act="startGame" data-id="${esc(k)}"${
              hold ? ` data-hold="${hold}"` : ''
            }>${asked ? hold : `${ICON.play}開始`}</button>`
      }<span class="ord"><button class="btn" data-act="moveGame" data-d="-1" data-id="${esc(k)}" aria-label="往前"${
        i ? '' : ' disabled'
      }>${ICON.up}</button><button class="btn" data-act="dropGame" data-id="${esc(k)}" aria-label="移除">${
        ICON.x
      }</button></span></li>`;
    })
    .join('')}</ol></section>`;
  const libShow = S.libOpen === null ? !line.length : S.libOpen; // 這場還沒排遊戲時預設展開，其他時候收起來
  h += `<section><button class="lib-head" data-act="libToggle" aria-expanded="${
    libShow
  }"><h2>遊戲庫</h2><span class="soft small">${libCount()} 個</span><span class="chev">${ICON.up}</span></button>${
    libShow ? pickerHtml() : ''
  }</section>`;
  if (info().tv) {
    // 電視配色放最下面：只換電視畫面，玩家手機不變
    const th = info().theme || '';
    h += `<section><div class="head"><h2>電視配色</h2></div><div class="themes">${THEMES.map(
      ([id, n]) =>
        `<button class="th" data-act="setTheme" data-id="${id}" aria-pressed="${th === id}"><span class="th-sw"${
          id ? ` data-theme="${id}"` : ''
        }><b>字</b><b>分</b><i>${[0, 1, 2, 3].map((o) => `<s class="tc${o}"></s>`).join('')}</i></span>${n}</button>`,
    ).join('')}</div></section>`;
  }
  return h;
}

const libCount = () => {
  const hid = new Set(
    String(info().hide || '')
      .split(',')
      .filter(Boolean),
  );
  return (
    GAMES.filter((g) => !hid.has(`a:${g.id}`)).length +
    Object.entries(S.lib).filter(([id, g]) => g.kind === 'phys' && !hid.has(`l:${id}`)).length
  );
};

function pickerHtml() {
  const have = new Set(lineup());
  const app = (phone) =>
    GAMES.map((g) => [g.id, APPS[g.id]])
      .filter(([, a]) => !!a.phone === phone)
      .map(([id, a]) => [
        `a:${id}`,
        a.name,
        a.modes
          .map((m) => MODES[m])
          .concat(a.aid ? [`畫面：${a.aid}`] : [])
          .join('・'),
      ]);
  const phys = Object.entries(S.lib)
    .filter(([, g]) => g.kind === 'phys')
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'zh-Hant'))
    .map(([id, g]) => [
      `l:${id}`,
      g.name,
      String(g.modes || 'all')
        .split(',')
        .map((m) => MODES[m])
        .filter(Boolean)
        .join('・'),
    ]);
  const hid = new Set(
    String(info().hide || '')
      .split(',')
      .filter(Boolean),
  );
  const shown = (l) => l.filter(([k]) => !hid.has(k)); // 管理者藏起來的不列
  const row = ([k, n, d]) =>
    `<li class="item"><span class="who"><b>${esc(n)}</b><span class="soft small">${esc(d)}</span></span>${
      have.has(k)
        ? '<span class="tag">已加入</span>'
        : `<button class="btn sm" data-act="addGame" data-id="${esc(k)}">${ICON.plus}加入</button>`
    }</li>`;
  const groups = [
    ['手機遊戲', shown(app(true))],
    ['實體遊戲・附畫面', shown(app(false))],
    ['實體遊戲', shown(phys)],
  ].filter(([, l]) => l.length);
  let h = `<div class="card">${
    groups.length
      ? groups.map(([t, l]) => `<p class="sub">${t}</p><ul>${l.map(row).join('')}</ul>`).join('')
      : '<p class="soft small">遊戲庫是空的。</p>'
  }`;
  h += S.newGame
    ? `<form data-form="newGame" style="margin-top:var(--space-md)"><label class="fld"><span>名稱</span><input id="f-ng" data-draft="ngName" maxlength="20" autocomplete="off"></label><label class="fld"><span>說明 <span class="soft small">一行一句，可空著</span></span><textarea data-draft="ngLines" maxlength="500"></textarea></label>` +
      `<p class="sub">對陣方式</p><div class="grid2">${Object.entries(MODES)
        .map(
          ([m, t]) =>
            `<label class="check"><input type="checkbox" data-ngmode="${m}"${
              (S.drafts.ngModes || 'all').split(',').includes(m) ? ' checked' : ''
            }>${t}</label>`,
        )
        .join('')}</div>` +
      `<div class="acts"><button class="btn go">新增並加入</button><button type="button" class="btn" data-act="newGame" data-d="0">取消</button></div></form>`
    : `<div class="acts"><button class="btn" data-act="newGame" data-d="1">${ICON.plus}新增實體遊戲</button></div>`;
  return `${h}</div>`;
}

// 電視有接、但沒在放遊戲畫面時，給主持人的提醒
const tvOffGame = () => info().tv && !(fc() && fc().p === 'game');

export const tvOffBanner = () =>
  tvOffGame()
    ? '<div class="banner" style="margin-top:var(--space-sm);display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);flex-wrap:wrap"><span>電視沒在放遊戲畫面</span><button class="btn sm" data-act="fcGo" data-id="game">放遊戲畫面</button></div>'
    : '';
