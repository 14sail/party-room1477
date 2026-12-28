// 主持人的遊戲分頁：今天的遊戲、遊戲庫、投影按鈕。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { S } from './state.js';
import { cur, fc, hostPlays, info, myPid } from './data.js';
import { THEMES, avOf } from './look.js';
import { GAMES, MODES } from '../games/list.js';
import { APPS, KIND, curApp, curItem, curMode, itemOf, kindOf, lineup } from './catalog.js';
import { askBtn } from './render.js';
import { quickScore } from './board.js';

export function hostGameView() {
  const f = fc();
  const c = cur();
  const it = curItem();
  const line = lineup();
  const pages = [
    ['board', '計分榜'],
    ['qr', '入場 QR'],
    ['text', '白板'],
  ]
    .concat(info().gift ? [['gift', '交換禮物']] : [])
    .concat(
      it
        ? [
            ['intro', '遊戲說明'],
            ['game', '遊戲畫面'],
          ]
        : [],
    );
  const nowName = f
    ? (pages
        .concat([
          ['draw', '隨機分隊'],
          ['gift', '交換禮物'],
        ])
        .find((p) => p[0] === f.p) || [])[1] || ''
    : '';
  let h = '';
  // 主持人也下場：開了手機遊戲（或還沒選名字）時，最上面放一顆很顯眼的「你也要玩」
  if (hostPlays() && (!myPid() || (curApp() && curApp().phone)))
    h += `<button class="play-me" data-tab="me">${
      myPid() ? avOf(myPid()) : ''
    }<span><b>你也要玩</b><span class="small">${
      myPid() ? `${esc(it ? it.name : '')}・到「我」操作` : '先選你的名字'
    }</span></span><span class="go-ic">${ICON.play}</span></button>`;
  h += `<section><div class="head"><h2>${info().tv ? '電視顯示' : '投影到手機'}</h2><span class="soft small">${
    f ? `正在放：${nowName}` : '沒在放'
  }</span></div>`;
  h += `<div class="tvbtns">${pages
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
  h += '</section>';

  if (it) {
    const app = curApp();
    const mode = curMode();
    h += `<section class="gm"><div class="head" style="margin-bottom:var(--space-sm)"><h2>${esc(it.name)}</h2>${askBtn(
      'endGame',
      '結束',
      '確定結束',
      '',
      'sm',
    )}</div>`;
    {
      const f = fc();
      h += `<div class="acts" style="margin-top:0;margin-bottom:var(--space-sm)"><button class="btn go" data-act="fcGo" data-id="intro" aria-pressed="${
        !!f && f.p === 'intro'
      }">${ICON.play}${
        f && f.p === 'intro' ? '重播說明' : '播放說明'
      }</button><button class="btn" data-act="fcGo" data-id="game" aria-pressed="${
        !!f && f.p === 'game'
      }">放遊戲畫面</button></div>`;
    }
    if (it.modes.length > 1)
      h += `<div class="seg">${it.modes
        .map(
          (m) =>
            `<button class="btn sm" data-act="setMode" data-id="${m}" aria-pressed="${m === mode}">${
              MODES[m]
            }</button>`,
        )
        .join('')}</div>`;
    h += app ? app.host(mode) : '';
    h += `<p class="sub">計分</p>${quickScore(mode)}`;
    h += '</section>';
  }

  // 上面是這場要玩的，下面是遊戲庫（按「加入」才排進這場）
  h += `<section><div class="head"><h2>這場的遊戲</h2>${
    line.length ? `<span class="soft small">${line.length} 個</span>` : ''
  }</div>`;
  if (!line.length) h += '<p class="soft">還沒加遊戲，從遊戲庫按「加入」。</p>';
  h += `<ol class="lineup">${line
    .map((k, i) => {
      const g = itemOf(k);
      const on = c && c.g === k;
      return `<li class="item${on ? ' cur' : ''}"><span class="who"><b>${esc(g.name)}</b><span class="soft small">${[
        KIND[kindOf(g)],
      ]
        .concat(g.modes.map((m) => MODES[m]))
        .join('・')}</span></span>${
        on
          ? '<span class="tag on">進行中</span>'
          : `<button class="btn sm go" data-act="startGame" data-id="${esc(k)}">${ICON.play}開始</button>`
      }<span class="ord"><button class="btn" data-act="moveGame" data-d="-1" data-id="${i}" aria-label="往前"${
        i ? '' : ' disabled'
      }>${ICON.up}</button><button class="btn" data-act="dropGame" data-id="${i}" aria-label="移除">${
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
