// 從底部拉上來的面板：更多、我、怎麼主持。一次只開一個（S.sheet），「更多」一次只展開一段（S.sec）。
// 畫在 #app 裡面：打字時先不重畫、草稿放回去、點擊分派，都跟其他畫面同一套
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { S } from './state.js';
import { fc, hasTeams, hostPlays, myPid, nameOf, player, role, team, teamOf } from './data.js';
import { avOf, calm, signed } from './look.js';
import { capOnly, curApp, curItem, curMode, lineup, needTeams } from './catalog.js';
import { MODE_BTN } from '../games/list.js';
import { castBody, castName, castTitle, setOnPage, settingsBody } from './host.js';
import { avView, myTeamHtml, namesHtml } from './me.js';
import { oldLogs, owed, paidLogs, picked, result, scorePanel } from './scoring.js';
import { askBtn } from './render.js';

const HELP_NONE = ['從遊戲庫按「加入」', '按遊戲旁的「開始」', '選好設定，再按「開始」', '玩完按 +50 加分'];
// 自己新增的實體遊戲：兩種主持人看到的按鈕不一樣
const HELP_PHYS = ['大家到現場玩', '玩完，點贏的人', '按 +50 或 +100', '換遊戲先按「結束」'];
const HELP_PHYS_PLAY = ['大家到現場玩', '玩完按「加分」', '點贏的人，按 +50', '換遊戲按「更多」結束遊戲'];

// 照現在的階段，說該按哪一顆
function nowText() {
  const it = curItem();
  if (hostPlays() && !myPid()) return '先選你的名字';
  if (!it) return lineup().length ? '按遊戲旁的「開始」' : '從遊戲庫按「加入」';
  if (needTeams()) return '先到「設定」分隊';
  const r = result();
  if (oldLogs(r).length) return '已加過分，先按「復原」';
  if (owed().length) return r.tip || '現在按 +50 或 +100';
  const app = curApp();
  const n = app && app.next();
  if (!n) return '';
  return n.tip || (n.disabled ? '' : `現在按「${n.label}」`);
}

function helpHtml() {
  const app = curApp();
  const now = nowText();
  const lines = !curItem() ? HELP_NONE : app ? app.help : hostPlays() ? HELP_PHYS_PLAY : HELP_PHYS;
  return `${now ? `<p class="help-now">${esc(now)}</p>` : ''}<ol class="help-steps">${lines
    .map((l, i) => `<li><b>${i + 1}</b>${esc(l)}</li>`)
    .join('')}</ol>`;
}

function meHtml() {
  const me = hostPlays() && myPid();
  if (!me) return '';
  if (S.avOpen) return avView();
  if (S.nameOpen)
    return `<h2>你是誰？</h2>${namesHtml()}<div class="acts"><button class="btn" data-act="nameClose">取消</button></div>`;
  const t = team(teamOf(me));
  return (
    `<div class="card me-card">${avOf(me) || ''}<div style="min-width:0"><b>${esc(nameOf(me))}</b>${
      t ? `<span class="soft small">${esc(t.n)}</span>` : ''
    }</div></div>` +
    `<div class="acts"><button class="btn sm" data-act="avOpen">${
      (player(me) || {}).av ? '換形象' : '選形象'
    }</button><button class="btn sm" data-act="nameOpen">換名字</button>${askBtn(
      'quitPlay',
      '不玩了',
      '確定不玩',
      '',
      'sm',
    )}</div>${hasTeams() && t ? myTeamHtml(me) : ''}`
  );
}

function moreHtml() {
  if (!curItem() || !hostPlays() || !myPid() || S.tab !== 'game') return '';
  const app = curApp();
  const r = result();
  const paid = r ? paidLogs(r.key) : [];
  const n = picked().length;
  const own = app && !needTeams() && app.more ? app.more() : '';
  const set = setOnPage() ? '' : settingsBody(app);
  const sec = (id, title, now, body) => {
    const open = S.sec === id;
    return `<div class="sec sec-${id}"><button class="lib-head" data-act="sheetSec" data-id="${id}" aria-expanded="${open}"><b>${title}</b><span class="soft small">${now}</span><span class="chev">${
      ICON.up
    }</span></button>${open ? `<div class="sec-body">${body()}</div>` : ''}</div>`;
  };
  return (
    sec('score', '加分', paid.length ? `已加 ${signed(paid[0].d)}` : n ? `選了 ${n} 個` : '', scorePanel) +
    (own ? sec('game', '遊戲', '', () => own) : '') +
    (set
      ? sec('set', '設定', [MODE_BTN[curMode()], capOnly() ? '只讓小隊長' : ''].filter(Boolean).join('・'), () => set)
      : '') +
    sec('tv', castTitle(), fc() ? castName() : '沒投影', castBody) +
    `<div class="sec sec-end">${askBtn('endGame', '結束遊戲', '確定結束', '', 'full')}</div>`
  );
}

const PANELS = { more: ['更多', moreHtml], me: ['我', meHtml], help: ['怎麼主持', helpHtml] };

export const helpBtn = () =>
  '<button class="btn help-btn" data-act="sheet" data-id="help" aria-label="怎麼主持">?</button>';

export function sheetHtml() {
  const p = role() === 'host' && PANELS[S.sheet];
  const body = p ? p[1]() : '';
  if (!body) {
    S.sheet = '';
    return '';
  }
  // data-k 換了就從頭看，一樣就留在原來捲到的地方（render.js）
  return `<div class="sheet"><div class="sheet-bg" data-act="sheetClose"></div><div class="sheet-panel" id="sheet" role="dialog" aria-modal="true" aria-label="${
    p[0]
  }" tabindex="-1"><div class="sheet-head"><h2>${
    p[0]
  }</h2><button class="btn sheet-x" data-act="sheetClose" aria-label="收起">${
    ICON.x
  }</button></div><div class="sheet-body" data-k="${S.sheet}${S.avOpen}${S.nameOpen}">${body}</div></div></div>`;
}

// 整頁重畫後補動畫：跟重畫前比，剛打開或剛收起的才動，資料更新的重畫不會重播。
// was 是重畫前的面板（已經不在畫面上），收起時借它演完再拿掉
export function moveSheet($app, was) {
  const now = $app.querySelector('.sheet');
  const opened = (el) => (el && (el.querySelector('.sec > [aria-expanded=true]') || { dataset: {} }).dataset.id) || '';
  const a = opened(was);
  const b = opened(now);
  // 展開的那段在下面看不到時，捲到看得見
  const show = () => now.querySelector(`.sec-${b}`).scrollIntoView({ block: 'nearest' });
  if (calm.matches) {
    if (was && b && a !== b) show();
    return;
  }
  const go = (el, frames, end) => {
    el.animate(frames, { duration: 200, easing: 'ease-out' }).onfinish = end || null;
  };
  const slide = (el, open, end) => {
    const order = (list) => (open ? list : list.reverse());
    go(el.querySelector('.sheet-bg'), order([{ opacity: 0 }, { opacity: 1 }]));
    go(el.querySelector('.sheet-panel'), order([{ transform: 'translateY(100%)' }, { transform: 'none' }]), end);
  };
  if (now && !was) slide(now, true);
  if (was && !now) {
    was.inert = true;
    document.body.append(was);
    slide(was, false, () => was.remove());
  }
  if (!now || !was || a === b) return;
  // 「更多」的一段展開、另一段收起
  const shut = a && was.querySelector(`.sec-${a} .sec-body`);
  const home = a && now.querySelector(`.sec-${a}`);
  const fold = (el, open, end) => {
    const h = [
      { height: 0, opacity: 0, overflow: 'hidden' },
      { height: `${el.offsetHeight}px`, opacity: 1, overflow: 'hidden' },
    ];
    go(el, open ? h : h.reverse(), end);
  };
  if (b) fold(now.querySelector(`.sec-${b} .sec-body`), true, show);
  if (shut && home) {
    shut.inert = true;
    home.append(shut);
    fold(shut, false, () => shut.remove());
  }
}
