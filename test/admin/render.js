// 整頁重畫：看目前狀態決定放哪個畫面。
import { loginView, signedIn } from './login.js';
import { esc } from '../shared/util.js';
import { S } from './state.js';
import { roomView, roomsView } from './rooms.js';
import { libView } from './library.js';

export const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $nav = document.getElementById('nav');

export const askBtn = (act, label, sure, extra) =>
  `<button class="btn${S.asking === act + (extra || '') ? ' warn' : ''}" data-act="${act}"${
    extra ? ` data-id="${esc(extra)}"` : ''
  }>${S.asking === act + (extra || '') ? sure : label}</button>`;

export function render() {
  const typing =
    document.activeElement &&
    /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) &&
    $app.contains(document.activeElement);
  render.missed = !!typing && render.soft; // 打字中資料更新不重畫，離開輸入框再補
  if (render.missed) return;
  const showTabs = S.isAdmin && !S.sel;
  $nav.hidden = !showTabs;
  if (showTabs)
    $tabs.innerHTML = [
      ['rooms', '房間'],
      ['lib', '遊戲庫'],
    ]
      .map(([k, t]) => `<button class="tab" data-tab="${k}"${k === S.tab ? ' aria-current="page"' : ''}>${t}</button>`)
      .join('');
  $app.innerHTML = (S.everOnline && !S.online ? '<p class="banner">連不上，先不能改</p>' : '') + view();
  document.querySelectorAll('[data-draft]').forEach((el) => {
    const v = S.drafts[el.dataset.draft];
    if (v !== undefined && el.type !== 'checkbox') el.value = v;
  });
}

render.soft = false;
render.missed = false;

export const refresh = () => {
  render.soft = true;
  render();
  render.soft = false;
};

function view() {
  if (S.loadErr)
    return `<p class="banner">${esc(
      S.loadErr,
    )}</p><div class="acts"><button class="btn" data-act="reload">重新載入</button></div>`;
  if (!S.authReady) return '<p class="soft">載入中</p>';
  if (!S.me) return loginView();
  if (!S.isAdmin)
    return `<h2>這個帳號還不是管理者</h2><p class="soft" style="margin-top:var(--space-sm)">${esc(
      signedIn() ? signedIn().email : '',
    )}</p><p class="soft" style="margin-top:var(--space-xs)">帳號 id：<span class="code">${esc(
      S.me,
    )}</span></p><p class="soft small" style="margin-top:var(--space-xs)">要在 Firebase 後台的 admins 底下加上這個 id，值設 true。</p><div class="acts"><button class="btn" data-act="logout">登出</button></div>`;
  if (S.sel)
    return S.rooms[S.sel]
      ? roomView(S.sel)
      : '<p class="soft">這個房間不在了。</p><div class="acts"><button class="btn" data-act="pick" data-id="">回房間列表</button></div>';
  return S.tab === 'lib' ? libView() : roomsView();
}
