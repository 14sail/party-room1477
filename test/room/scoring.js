// 加分：一次選好幾個人（或隊）再按分數。計分榜、遊戲分頁、下場玩時的主持列共用。
import { esc } from '../shared/util.js';
import { shape, signed } from './look.js';
import { S } from './state.js';
import { hasTeams, logs, nameOf, player, players, team, teamOf, teams } from './data.js';
import { curApp, curSet, curTo } from './catalog.js';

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

// 遊戲出結果時，先選好贏的人；主持人自己選過、或這個結果已經加過分（show/set/<遊戲>/paid，重新整理或換一支手機也算）就不再動
export function pickWinners() {
  const app = curApp();
  const r = app && app.result ? app.result() : null;
  if (!r && S.pickedFor) {
    S.pickedFor = ''; // 換下一個人或下一題了，上一個結果選的人不要留著
    S.picked = [];
  }
  if (!r) return;
  if (curSet().paid === r.key) {
    if (S.paidFor !== r.key) S.picked = [];
    S.paidFor = S.pickedFor = r.key;
    return;
  }
  if (S.pickedFor === r.key) return;
  const mine = !S.pickedFor && picked().length; // 結果出來前主持人就選好了
  S.pickedFor = r.key;
  if (mine) return;
  const p = r.p || [];
  const t = r.t && r.t.length ? r.t : [...new Set(p.map(teamOf).filter(Boolean))];
  S.picked = p.map((id) => `p:${id}`).concat(t.map((id) => `t:${id}`));
}

export function scorePanel() {
  pickWinners();
  const to = curTo();
  const list =
    to === 't' ? teams().map((t) => [`t:${t.id}`, t.n, t.o]) : players().map((p) => [`p:${p.id}`, p.n, null]);
  if (!list.length) return '<p class="soft small">還沒有名單。</p>';
  const on = picked();
  const all = on.length === list.length;
  let h = '<div class="score-panel">';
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
