// 玩家的畫面：選名字、選形象、我的隊、遊戲。下場玩的主持人也用這幾塊（host.js、sheet.js）。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { CHARS, charsOn } from '../shared/chars.js';
import { S } from './state.js';
import { info, members, myPid, player, players, team, teamOf } from './data.js';
import { AVS, CROWN, artOf, avPic, teamChip } from './look.js';
import { curApp, curItem, needTeams } from './catalog.js';

export function pickView() {
  const list = players();
  let h = '<h2>你是誰？</h2>';
  if (!list.length) h += '<p class="soft" style="margin-top:var(--space-sm)">等主持人加名單。</p>';
  else h += namesHtml();
  if (info().tv)
    h += `<section><div class="head"><h2>這台要接電視？</h2></div><button class="btn full" data-act="beTv">${
      ICON.tv
    }觀賽（只看不玩）</button></section>`;
  return h;
}

export const namesHtml = () =>
  `<div class="names">${players()
    .map((p) => {
      const taken = p.by && p.by !== S.uid;
      const mine = p.by === S.uid;
      return (
        `<button class="btn" data-act="iam" data-id="${esc(p.id)}"${taken ? ' disabled' : ''}${
          mine ? ' aria-pressed="true"' : ''
        }>` +
        `<span>${esc(p.n)}${taken ? '<small>已有人選</small>' : mine ? '<small>現在的</small>' : ''}</span></button>`
      );
    })
    .join('')}</div>`;

export function avView() {
  const me = myPid();
  const mine = (player(me) || {}).av || '';
  const by = {};
  players().forEach((p) => {
    if (p.av && p.id !== me) by[p.av] = p.n;
  });
  // 真人角色：管理者替這間房勾選的，加上我正在用的（剛被取消勾選也留到自己換掉）
  const on = charsOn(info().chars);
  const cast = CHARS.filter(([k]) => on.has(k) || k === mine);
  let h = `<h2>選一個形象</h2><div class="avs">${[...cast, ...AVS]
    .map(([k, n], i) => {
      const taken = by[k];
      return `<button class="btn${i < cast.length ? ' special' : ''}" data-act="setAv" data-id="${k}" aria-pressed="${
        k === mine
      }"${taken ? ' disabled' : ''}>${avPic(k, k === mine)}<span>${n}${
        taken ? `<small>${esc(taken)}</small>` : ''
      }</span></button>`;
    })
    .join('')}</div>`;
  return `${h}<div class="acts"><button class="btn${mine ? ' go' : ''}" data-act="avDone">${
    mine ? '好了' : '先不選'
  }</button></div>`;
}

// 玩家看自己這隊；小隊長可以排出場順序
export function myTeamHtml(me) {
  const tid = teamOf(me);
  const t = team(tid);
  const cap = t.cap === me;
  const list = members(tid);
  return `<section><div class="head"><h2>我的隊</h2>${teamChip(tid)}</div>${
    cap ? '<p class="soft small" style="margin-bottom:var(--space-sm)">你是小隊長，可以排出場順序。</p>' : ''
  }<ol>${list
    .map(
      (p, i) =>
        `<li class="item"><span class="rank" style="width:1.75rem">${i + 1}</span><span class="who"><b>${esc(p.n)}${
          t.cap === p.id ? ' ' : ''
        }</b></span>${t.cap === p.id ? CROWN : ''}${
          cap
            ? `<span class="ord"><button class="btn" data-act="capOrd" data-id="${esc(
                p.id,
              )}" data-d="-1" aria-label="往前"${i ? '' : ' disabled'}>${
                ICON.up
              }</button><button class="btn" data-act="capOrd" data-id="${esc(p.id)}" data-d="1" aria-label="往後"${
                i < list.length - 1 ? '' : ' disabled'
              }>${ICON.down}</button></span>`
            : ''
        }</li>`,
    )
    .join('')}</ol></section>`;
}

export const gameTitle = (it) =>
  `<div class="game-title">${artOf(it)}<h2 style="font-size:var(--text-xl)">${esc(it.name)}</h2></div>${
    it.sizes ? `<p class="soft small" style="margin-top:4px">${esc(it.sizes)}</p>` : ''
  }`;
export const appView = (app) => (app && app.phone ? app.phone() : app && app.watch ? app.watch() : '');
export const linesHtml = (it) =>
  it.lines.length
    ? `<ol style="margin-top:var(--space-md)">${it.lines.map((l) => `<li class="item">${esc(l)}</li>`).join('')}</ol>`
    : '';

export function playerGameView() {
  const it = curItem();
  if (!it) return '<h2>還沒開始</h2><p class="soft" style="margin-top:var(--space-sm)">等主持人開遊戲。</p>';
  return `${gameTitle(it)}${
    needTeams()
      ? '<p class="banner info" style="margin-top:var(--space-sm)">這個遊戲要分隊才能玩</p>'
      : appView(curApp())
  }${linesHtml(it)}`;
}
