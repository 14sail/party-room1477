// 加分：一次選好幾個人（或隊）再按分數。計分榜、遊戲分頁、下場玩時的「更多」共用。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { shape, signed } from './look.js';
import { S } from './state.js';
import { hasTeams, logs, nameOf, player, players, sNow, team, teamOf, teams } from './data.js';
import { curApp, curSet, curTo } from './catalog.js';
import { askBtn } from './render.js';

export const PAD = [-100, -50, 50, 100];

// 同一次加的分數時間相同，復原時一起退
export const lastBatch = () => {
  const all = logs();
  const last = all[all.length - 1];
  return last ? all.filter((l) => l.at === last.at) : [];
};
export const whoText = (list) => {
  const n = list.map((l) => (l.k === 't' ? (team(l.to) || {}).n : nameOf(l.to))).filter(Boolean);
  return n.length > 3 ? `${n.slice(0, 2).join('、')} 等 ${n.length} 個` : n.join('、');
};

const alive = (k) => (k[0] === 't' ? !!team(k.slice(2)) : !!player(k.slice(2)));
export const picked = () => S.picked.filter((k) => alive(k) && k[0] === curTo());

export const result = () => {
  const app = curApp();
  return app && app.result ? app.result() : null;
};
// 這個結果贏的人和隊
function winKeys(r) {
  const p = r.p || [];
  const t = r.t && r.t.length ? r.t : [...new Set(p.map(teamOf).filter(Boolean))];
  return p.map((id) => `p:${id}`).concat(t.map((id) => `t:${id}`));
}
// 這個遊戲加過分的結果，存在 show/set/<遊戲>/paid = { 結果的 key: 那次 log 的時間 }。
// 舊資料只記一個 key、沒有時間：當成加過（0），不能再直接加
const asPaid = (p) => (p && typeof p === 'object' ? p : p ? { [p]: 0 } : {});
const logsAt = (at) => (at ? logs().filter((l) => l.at === at) : []);
const paidAt = (key) => asPaid(curSet().paid)[key];
export const paidLogs = (key) => logsAt(paidAt(key));
export const settled = (key) => paidAt(key) === 0 || paidLogs(key).length > 0;
// 同一局的數字改過、或重比過：改之前就加了的分，要先退掉
export const oldLogs = (r) =>
  r && r.round && !settled(r.key)
    ? Object.entries(asPaid(curSet().paid)).flatMap(([k, at]) => (k.startsWith(r.round) ? logsAt(at) : []))
    : [];
// 這些 log 是哪幾個結果的第一次：一起退，才能再加
export const paidKeys = (list) =>
  Object.entries(asPaid(curSet().paid))
    .filter(([, at]) => list.some((l) => l.at === at))
    .map(([k]) => k);

// 搶「這個結果由我加分」：兩位主持人同時按只有一個搶得到。
// 搶到了卻沒寫到分數（手機剛好斷線）的，15 秒後可以再搶
const CLAIM_MS = 15000;
export const claim = (key, at) => (now) => {
  const p = asPaid(now);
  if (p[key] === 0 || logsAt(p[key]).length || sNow() - p[key] < CLAIM_MS) return undefined;
  return { ...p, [key]: at };
};

// 加給這些人算不算這個結果的分：要是加分，而且裡面有贏的人（或他的隊）
export const paysWin = (r, keys, d) => d > 0 && keys.some((k) => winKeys(r).includes(k));

// 出結果了、還沒加分：直接加分只給贏的人。要換人走「更多」
export function owed() {
  const r = result();
  if (!r || settled(r.key) || oldLogs(r).length) return [];
  return winKeys(r).filter((k) => alive(k) && k[0] === curTo());
}

// 主持列的直接加分：贏家 +50 +100，加過就換成「已加」和復原
export function winRow() {
  const r = result();
  if (!r) return '';
  // 名字太長只縮名字，後面的「等 3 個」「贏」「已加 +50」一定看得到
  const who = (list, word) =>
    `<b>${esc(whoText(list.slice(0, 1)))}</b><span>${list.length > 1 ? `等 ${list.length} 個 ` : ''}${word}</span>`;
  const now = paidLogs(r.key);
  const paid = now.length ? now : oldLogs(r);
  if (paid.length)
    return `<div class="win-row paid"><span class="win-who">${ICON.check}${who(
      paid,
      now.length ? `已加 ${signed(paid[0].d)}` : '已加過分',
    )}</span>${askBtn('undoWin', '復原', '確定復原', '', 'sm')}</div>`;
  const keys = owed();
  if (!keys.length) return '';
  return `<div class="win-row"><span class="win-who">${who(
    keys.map((k) => ({ k: k[0], to: k.slice(2) })),
    r.word || '贏',
  )}</span>${[50, 100]
    .map((d) => `<button class="btn sm plus" data-act="winScore" data-d="${d}">${signed(d)}</button>`)
    .join('')}</div>`;
}

// 遊戲出結果時，先選好贏的人；主持人自己選過、或這個結果已經加過分（重新整理或換一支手機也算）就不再動
export function pickWinners() {
  const r = result();
  if (!r && S.pickedFor) {
    S.pickedFor = ''; // 換下一個人或下一題了，上一個結果選的人不要留著
    S.picked = [];
  }
  if (!r) return;
  if (oldLogs(r).length) {
    // 前一次的分還沒退：先不選，退掉後再選好贏的人
    if (S.pickedFor !== `old ${r.key}`) S.picked = [];
    S.pickedFor = `old ${r.key}`;
    return;
  }
  if (settled(r.key)) {
    if (S.paidFor !== r.key) S.picked = [];
    S.paidFor = S.pickedFor = r.key;
    return;
  }
  if (S.pickedFor === r.key) return;
  const mine = !S.pickedFor && picked().length; // 結果出來前主持人就選好了
  S.pickedFor = r.key;
  if (mine) return;
  S.picked = winKeys(r);
}

export function scorePanel() {
  pickWinners();
  const to = curTo();
  const list =
    to === 't' ? teams().map((t) => [`t:${t.id}`, t.n, t.o]) : players().map((p) => [`p:${p.id}`, p.n, null]);
  if (!list.length) return '<p class="soft small">還沒有名單。</p>';
  const on = picked();
  const all = on.length === list.length;
  const old = oldLogs(result());
  let h = '<div class="score-panel">';
  if (old.length)
    h += `<div class="banner info old-paid"><span>已加過分：${esc(whoText(old))} ${signed(old[0].d)}</span>${askBtn(
      'undoWin',
      '復原',
      '確定復原',
      '',
      'sm',
    )}</div>`;
  if (hasTeams())
    h += `<div class="score-to"><button class="btn sm" data-act="scoreTo" data-d="p" aria-pressed="${
      to === 'p'
    }">給個人</button><button class="btn sm" data-act="scoreTo" data-d="t" aria-pressed="${
      to === 't'
    }">給隊伍</button></div>`;
  h += `<div class="picks">${list
    .map(
      ([k, n, o]) =>
        `<button class="btn${o === null ? '' : ` tc${o}`}" data-act="pick" data-id="${esc(k)}" aria-pressed="${on.includes(
          k,
        )}">${o === null ? '' : shape(o)}${esc(n)}</button>`,
    )
    .join('')}</div>`;
  h += `<div class="pick-bar"><span class="soft small">${
    on.length ? `選了 ${on.length} 個` : '點名字，可以選好幾個'
  }</span><button class="btn sm" data-act="pickAll" data-d="${all ? 0 : 1}">${all ? '都不選' : '全選'}</button></div>`;
  const off = on.length ? '' : ' disabled';
  h += `<div class="pad">${PAD.map(
    (d) => `<button class="btn${d > 0 ? ' plus' : ''}" data-act="scoreMany" data-d="${d}"${off}>${signed(d)}</button>`,
  ).join(
    '',
  )}<form class="inline" data-form="scoreMany"><input data-draft="many" maxlength="6" autocomplete="off" placeholder="自訂，扣分打 -30" aria-label="自訂分數"><button class="btn"${off}>送出</button></form></div>`;
  return `${h}</div>`;
}
