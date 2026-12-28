// 計分榜與加分鍵盤。
import { esc } from '../shared/util.js';
import { CROWN, avOf, shape, signed } from './look.js';
import { S } from './state.js';
import {
  hasTeams,
  logs,
  myPid,
  nameOf,
  player,
  players,
  ranked,
  rankedTeams,
  role,
  team,
  teamOf,
  teams,
} from './data.js';

import { askBtn } from './render.js';
import { myTeamHtml } from './me.js';

export function boardView() {
  const host = role() === 'host';
  const me = myPid();
  const list = ranked();
  if (!list.length)
    return `<h2>還沒有人上場</h2><p class="soft" style="margin-top:var(--space-sm)">${
      host ? '先到設定加名單。' : '等主持人開場。'
    }</p>${host ? '<div class="acts"><button class="btn go" data-tab="setup">加名單</button></div>' : ''}`;
  let h = '';
  if (hasTeams()) {
    h += `<div class="teams">${rankedTeams()
      .map((t) => {
        const inner = `<span class="tn">${shape(t.o)}${esc(t.n)}</span><span class="score">${t.s}</span>`;
        return host
          ? `<button class="tcard tc${t.o}${t.lead ? ' lead' : ''}" data-act="row" data-id="t:${t.id}" aria-expanded="${
              S.openRow === `t:${t.id}`
            }">${inner}</button>`
          : `<div class="tcard tc${t.o}${t.lead ? ' lead' : ''}">${inner}</div>`;
      })
      .join('')}</div>`;
    if (host && S.openRow.startsWith('t:') && team(S.openRow.slice(2)))
      h += `<div class="tpad">${padHtml('t', S.openRow.slice(2), `${team(S.openRow.slice(2)).n} 整隊`)}</div>`;
  }
  const top = list.length > 1 && list[0].s !== list[list.length - 1].s ? list[0].s : null;
  if (hasTeams()) h += '<div class="board-head"><p class="sub" style="margin:0">個人</p></div>';
  h += `<ol class="board">${list
    .map((p) => {
      const t = team(p.team);
      const cls = `row${p.s === top ? ' lead' : ''}${p.id === me ? ' mine' : ''}${t ? ` tm tc${t.o}` : ''}`;
      const inner = `<span class="rank">${p.rank}</span><span class="name">${avOf(p.id)}${t ? shape(t.o) : ''}${esc(
        p.n,
      )}${t && t.cap === p.id ? CROWN : ''}${
        p.id === me ? '<span class="soft">我</span>' : ''
      }</span><span class="score">${p.s}</span>`;
      return `<li class="${cls}">${
        host
          ? `<button class="line" data-act="row" data-id="p:${esc(p.id)}" aria-expanded="${
              S.openRow === `p:${p.id}`
            }">${inner}</button>${S.openRow === `p:${p.id}` ? padHtml('p', p.id) : ''}`
          : `<div class="line">${inner}</div>`
      }</li>`;
    })
    .join('')}</ol>`;
  if (host) {
    const last = logs().slice(-1)[0];
    if (last)
      h += `<div class="undo"><span class="soft small">上一筆：${esc(
        last.k === 't' ? (team(last.to) || {}).n || '' : nameOf(last.to),
      )} ${signed(last.d)}</span>${askBtn('undo', '復原', '確定復原')}</div>`;
  }
  if (!host && me && hasTeams() && teamOf(me)) h += myTeamHtml(me);
  if (!host && me)
    h += `<div class="acts" style="justify-content:center;margin-top:var(--space-xl)"><button class="btn sm" data-act="avOpen">${
      avOf(me) || ''
    }${(player(me) || {}).av ? '換形象' : '選形象'}</button><button class="link" data-act="notMe">我不是${esc(
      nameOf(me),
    )}</button></div>`;
  return h;
}

const PAD = [-100, 100, 250, 500];

function padHtml(k, id, label) {
  return `<div class="pad">${label ? `<p class="small soft" style="grid-column:1/-1">${esc(label)}</p>` : ''}${PAD.map(
    (d) =>
      `<button class="btn" data-act="score" data-key="${k}" data-id="${esc(id)}" data-d="${d}">${signed(d)}</button>`,
  ).join('')}<form class="inline" data-form="score" data-key="${k}" data-id="${esc(id)}">${[
    ['1', '加'],
    ['-1', '扣'],
  ]
    .map(
      ([v, t]) =>
        `<button type="button" class="btn" data-act="padSign" data-key="${k}" data-id="${esc(id)}" data-d="${
          v
        }" aria-pressed="${(S.padNeg === `${k}:${id}`) === (v === '-1')}">${t}</button>`,
    )
    .join(
      '',
    )}<input data-draft="pad" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="自訂" aria-label="自訂分數"><button class="btn go">送出</button></form></div>`;
}

// 遊戲進行中的計分：人或隊，看對陣方式
export function quickScore(mode) {
  const byTeam = (mode === 'team' || mode === 'all') && hasTeams();
  if (byTeam)
    return `<div class="seg">${teams()
      .map(
        (t) =>
          `<button class="btn tc${t.o}" data-act="row" data-id="g:t:${t.id}" aria-pressed="${
            S.openRow === `g:t:${t.id}`
          }">${shape(t.o)}${esc(t.n)}</button>`,
      )
      .join('')}</div>${
      S.openRow.startsWith('g:t:')
        ? `<div style="margin-top:var(--space-sm)">${padHtml('t', S.openRow.slice(4))}</div>`
        : ''
    }`;
  const list = players();
  if (!list.length) return '<p class="soft small">還沒有名單。</p>';
  return `<div class="picks">${list
    .map(
      (p) =>
        `<button class="btn" data-act="row" data-id="g:p:${esc(p.id)}" aria-pressed="${
          S.openRow === `g:p:${p.id}`
        }">${esc(p.n)}</button>`,
    )
    .join('')}</div>${
    S.openRow.startsWith('g:p:')
      ? `<div style="margin-top:var(--space-sm)">${padHtml('p', S.openRow.slice(4), nameOf(S.openRow.slice(4)))}</div>`
      : ''
  }`;
}
