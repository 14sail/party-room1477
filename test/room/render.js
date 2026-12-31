// 分頁、整頁重畫；打字中或手指還按著時先不重畫。
import { $app, $focus, $invite, $me, $nav, $sound, $tabs, $title } from './page.js';
import { S } from './state.js';
import { $, esc } from '../shared/util.js';
import { cur, fc, hostPlays, info, isHost, myPid, nameOf, player, players, role, team, teamOf } from './data.js';
import { avOf } from './look.js';
import { curItem } from './catalog.js';
import { avView, pickView, playerGameView } from './me.js';
import { boardView } from './board.js';
import { hostGameView } from './host.js';
import { inviteCard, setupView } from './setup.js';
import { giftView } from './gift.js';
import { moveSheet, sheetHtml } from './sheet.js';

let pressed = false;
let dirty = false;

const typing = () => {
  const a = document.activeElement;
  return a && $app.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
};

export function refresh() {
  if (pressed || typing()) {
    dirty = true;
    return;
  }
  render();
}

const flush = () =>
  setTimeout(() => {
    if (dirty && !typing()) {
      dirty = false;
      render();
    }
  }, 80);

addEventListener('pointerdown', () => {
  pressed = true;
});

['pointerup', 'pointercancel'].forEach((t) =>
  addEventListener(t, () => {
    pressed = false;
    flush();
  }),
);

$app.addEventListener('focusout', flush);

export const askBtn = (act, label, sure, id, cls) => {
  const k = act + (id || '');
  return `<button class="btn ${cls || ''}${S.asking === k ? ' warn' : ''}" data-act="${act}"${
    id ? ` data-id="${esc(id)}"` : ''
  }>${S.asking === k ? sure : label}</button>`;
};

const keyOf = (el) => el.id || ['act', 'id', 'd', 'key', 'tab'].map((k) => el.dataset[k] || '').join('|');

function tabsFor() {
  const r = role();
  if (r === 'host')
    return [
      ['score', '計分榜'],
      ['game', '遊戲', hostPlays() && !!curItem()],
      ['setup', '設定'],
    ].concat(info().gift ? [['gift', '禮物']] : []);
  if (r === 'player' && myPid())
    return [
      ['score', '計分榜'],
      ['game', '遊戲', !!curItem()],
    ].concat(info().gift ? [['gift', '禮物']] : []);
  return [];
}

export function render() {
  dirty = false;
  document.body.classList.toggle('tv', role() === 'tv');
  const tabs = tabsFor();
  if (tabs.length && !tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
  $nav.hidden = !tabs.length;
  const a = document.activeElement;
  const k = a && a.tagName === 'BUTTON' && ($app.contains(a) || $tabs.contains(a) || $me.contains(a)) ? keyOf(a) : '';
  $tabs.innerHTML = tabs
    .map(
      ([t, label, dot]) =>
        `<button class="tab" data-tab="${t}"${t === S.tab ? ' aria-current="page"' : ''}>${
          label
        }${dot && t !== S.tab ? '<span class="dot" aria-label="進行中"></span>' : ''}</button>`,
    )
    .join('');
  $title.textContent = info().name || '遊戲房間';
  document.title = info().name || '遊戲房間';
  const me = myPid();
  $me.innerHTML =
    role() === 'host'
      ? `主持人${
          me ? `・<button class="me-btn" data-act="sheet" data-id="me">${avOf(me)}${esc(nameOf(me))}</button>` : ''
        }`
      : role() === 'player' && me
        ? avOf(me) + esc(nameOf(me)) + (teamOf(me) ? `・${esc(team(teamOf(me)).n)}` : '')
        : '';
  $invite.hidden = role() !== 'host';
  $invite.setAttribute('aria-expanded', S.inviteOpen);
  $sound.hidden = !(role() === 'host' && !info().tv);
  $sound.classList.toggle('off', !S.hostSound);
  $sound.setAttribute('aria-pressed', S.hostSound);
  const sheet = $app.querySelector('.sheet');
  const was = sheet && sheet.querySelector('.sheet-body');
  const top = was ? was.scrollTop : 0;
  $app.innerHTML =
    (S.everOnline && !S.online ? '<p class="banner">連不上，先不能改</p>' : '') +
    (S.room && info().open === false ? '<p class="banner info">這場已經結束了</p>' : '') +
    (role() === 'host' &&
    S.room &&
    (S.inviteOpen || (S.tab === 'score' && !players().some((p) => p.by && p.id !== myPid())))
      ? inviteCard(S.inviteOpen)
      : '') +
    view() +
    sheetHtml();
  document.querySelectorAll('#app [data-draft]').forEach((el) => {
    const v = S.drafts[el.dataset.draft];
    if (v !== undefined) el.value = v;
  });
  // 面板開著時，後面的頁首、分頁、頁面、主持列都不能碰
  const open = $app.querySelector('.sheet');
  [$title.closest('header'), $nav, ...$app.children].forEach((el) => {
    el.inert = !!open && el !== open;
  });
  if (k) {
    let el = [...document.querySelectorAll('#me button,#tabs button,#app button')].find((b) => keyOf(b) === k);
    // 加完分、復原完，原本那顆不見了：接到復原或下一步
    if (!el && !open && a.closest('.win-row,.sheet'))
      el =
        $app.querySelector('.win-row [data-act=undoWin]') || $app.querySelector('.host-row .next .go:not(:disabled)');
    if (el) el.focus({ preventScroll: true });
  }
  if (open && $focus.hidden && !open.contains(document.activeElement)) $('sheet').focus({ preventScroll: true });
  // 面板可以捲：點一個名字會重畫，要停在原來的位置
  const now = $app.querySelector('.sheet-body');
  if (was && now && was.dataset.k === now.dataset.k) now.scrollTop = top;
  moveSheet($app, sheet);
  const acts = [...$app.querySelectorAll('.next .btn')].map((b) => b.dataset.act);
  if (acts.length && acts.join() !== S.goKey) {
    S.goKey = acts.join();
    S.goAt = Date.now();
  }
  document.body.classList.toggle('has-bar', !!$app.querySelector('.host-bar'));
  document.body.classList.toggle('casting', role() === 'host' && !!fc());
}

function view() {
  if (S.phase === 'boot') return '<p class="soft">連線中</p>';
  if (S.phase === 'autherr') return msg('連不上', '請檢查網路後重新整理。', true);
  if (S.phase === 'noroom') return msg('還沒進房間', '請掃主持人給的 QR，或點群組裡的連結。');
  if (S.phase === 'nokey') return msg('進不了這個房間', '請掃主持人給的 QR，或點群組裡的連結。');
  if (S.phase === 'badkey') return msg('這個 QR 用不了', '可能已經換過，或這場已經結束了。跟主持人要新的。');
  if (S.phase === 'badinvite') return msg('主持人連結失效了', '可能已經作廢，或超過 7 天。請管理者再發一個。');
  if (S.phase === 'hostask')
    return '<h2>你是主持人嗎？</h2><div class="acts"><button class="btn go" data-act="hostYes">我是主持人</button><button class="btn" data-act="hostNo">不是</button></div>';
  if (S.phase === 'hostno') return msg('請用玩家的 QR 進來', '這個是主持人用的連結。跟主持人要玩家的 QR 或連結。');
  if (S.phase === 'lost')
    return msg('看不到這個房間了', isHost() ? '' : '可能主持人資格被收回，或房間被刪除了。', true);
  if (!S.room) return '<p class="soft">載入中</p>';
  const r = role();
  if (r === 'tv') return '';
  if (r === 'player' && !myPid()) return pickView();
  // 正在玩就先不擋著選形象，等這個遊戲結束
  if (r === 'player' && myPid() && (S.avOpen || (!(player(myPid()) || {}).av && !S.avSkip && !cur()))) return avView();
  if (S.tab === 'game') return r === 'host' ? hostGameView() : playerGameView();
  if (S.tab === 'setup' && r === 'host') return setupView();
  if (S.tab === 'gift') return giftView();
  return boardView();
}

const msg = (h, p, again) =>
  `<h2>${h}</h2>${
    p ? `<p class="soft" style="margin-top:var(--space-sm)">${p}</p>` : ''
  }${again ? '<div class="acts"><button class="btn" data-act="reload">重新整理</button></div>' : ''}`;
