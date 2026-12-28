// 分頁、整頁重畫；打字中或手指還按著時先不重畫。
import { $app, $invite, $me, $nav, $sound, $tabs, $title } from './page.js';
import { S } from './state.js';
import { esc } from '../shared/util.js';
import { fc, hostPlays, info, isHost, myPid, nameOf, player, players, role, team, teamOf } from './data.js';
import { avOf } from './look.js';
import { curItem } from './catalog.js';
import { avView, hostMeView, pickView, playerGameView } from './me.js';
import { boardView } from './board.js';
import { hostGameView } from './host.js';
import { inviteCard, setupView } from './setup.js';
import { giftView } from './gift.js';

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
      ['game', '遊戲'],
      ['setup', '設定'],
    ].concat(
      info().gift ? [['gift', '禮物']] : [],
      hostPlays() ? [['me', `${myPid() ? avOf(myPid()) : ''}我`, !!curItem()]] : [],
    );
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
  const k = a && a.tagName === 'BUTTON' && ($app.contains(a) || $tabs.contains(a)) ? keyOf(a) : '';
  $tabs.innerHTML = tabs
    .map(
      ([t, label, dot]) =>
        `<button class="tab${t === 'me' ? ' mine' : ''}" data-tab="${t}"${t === S.tab ? ' aria-current="page"' : ''}>${
          label
        }${dot && t !== S.tab ? '<span class="dot" aria-label="進行中"></span>' : ''}</button>`,
    )
    .join('');
  $title.textContent = info().name || '遊戲房間';
  document.title = info().name || '遊戲房間';
  const me = myPid();
  $me.innerHTML =
    role() === 'host'
      ? `主持人${me ? `・${avOf(me)}${esc(nameOf(me))}` : ''}`
      : role() === 'player' && me
        ? avOf(me) + esc(nameOf(me)) + (teamOf(me) ? `・${esc(team(teamOf(me)).n)}` : '')
        : '';
  $invite.hidden = role() !== 'host';
  $invite.setAttribute('aria-expanded', S.inviteOpen);
  $sound.hidden = !(role() === 'host' && !info().tv);
  $sound.classList.toggle('off', !S.hostSound);
  $sound.setAttribute('aria-pressed', S.hostSound);
  const panel = $app.querySelector('.host-bar .score-panel');
  const top = panel ? panel.scrollTop : 0;
  $app.innerHTML =
    (S.everOnline && !S.online ? '<p class="banner">連不上，先不能改</p>' : '') +
    (S.room && info().open === false ? '<p class="banner info">這場已經結束了</p>' : '') +
    (role() === 'host' &&
    S.room &&
    (S.inviteOpen || (S.tab === 'score' && !players().some((p) => p.by && p.id !== myPid())))
      ? inviteCard(S.inviteOpen)
      : '') +
    view();
  document.querySelectorAll('#app [data-draft]').forEach((el) => {
    const v = S.drafts[el.dataset.draft];
    if (v !== undefined) el.value = v;
  });
  if (k) {
    const el = [...document.querySelectorAll('#tabs button,#app button')].find((b) => keyOf(b) === k);
    if (el) el.focus({ preventScroll: true });
  }
  // 主持列的加分名單可以捲：點一個名字會重畫，要停在原來的位置
  const again = $app.querySelector('.host-bar .score-panel');
  if (again) again.scrollTop = top;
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
  if (r === 'player' && myPid() && (S.avOpen || (!(player(myPid()) || {}).av && !S.avSkip))) return avView();
  if (S.tab === 'me' && r === 'host') return hostMeView();
  if (S.tab === 'game') return r === 'host' ? hostGameView() : playerGameView();
  if (S.tab === 'setup' && r === 'host') return setupView();
  if (S.tab === 'gift') return giftView();
  return boardView();
}

const msg = (h, p, again) =>
  `<h2>${h}</h2>${
    p ? `<p class="soft" style="margin-top:var(--space-sm)">${p}</p>` : ''
  }${again ? '<div class="acts"><button class="btn" data-act="reload">重新整理</button></div>' : ''}`;
