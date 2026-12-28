// 交換禮物。
import { $focus } from './page.js';
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { Sfx } from './sound.js';
import { giftShow, gifts, myPid, nameOf, players, role } from './data.js';
import { askBtn } from './render.js';

export function giftView() {
  const host = role() === 'host';
  const me = myPid();
  const g = gifts();
  const gs = giftShow();
  const list = players();
  const order = (gs.order || '')
    .split(',')
    .filter((id) => g[id] !== undefined)
    .concat(Object.keys(g).filter((id) => !(gs.order || '').split(',').includes(id)));
  let h = '<h2>交換禮物</h2>';
  if (!host && me) {
    if (g[me] !== undefined)
      h += `<div class="mine-gift"><p class="quote">${esc(
        g[me],
      )}</p></div><p class="soft small" style="display:flex;gap:6px;align-items:center">${ICON.lock}已送出，${
        gs.open ? '已公布' : '等主持人公布'
      }</p>`;
    else if (!gs.open)
      h +=
        '<p class="soft" style="margin-block:var(--space-sm)">寫一句話介紹你的禮物，送出後不能改。</p><form data-form="gift"><textarea id="f-gift" data-draft="gift" maxlength="60" placeholder="例如：冬天的好朋友"></textarea><div class="acts"><button class="btn go">送出</button></div></form>';
  }
  if (host) {
    h += `<p class="soft" style="margin-top:var(--space-xs)">已交 ${Object.keys(g).length} / ${
      list.length
    }</p><div class="acts">${
      gs.open
        ? '<button class="btn" data-act="giftOpen" data-d="0">收起</button>'
        : `<button class="btn go" data-act="giftOpen" data-d="1"${
            Object.keys(g).length ? '' : ' disabled'
          }>公布句子</button>`
    }</div>`;
    if (!gs.open)
      h += `<ul style="margin-top:var(--space-md)">${list
        .map(
          (p) =>
            `<li class="item"><span class="who"><b>${esc(p.n)}</b></span>${
              g[p.id] !== undefined
                ? `<span class="tag on">已交</span>${askBtn('giftClear', '清掉', '確定清掉', p.id, 'sm')}`
                : '<span class="tag">還沒</span>'
            }</li>`,
        )
        .join('')}</ul>`;
  }
  if (gs.open) {
    const names = gs.names || {};
    h += `<ol class="glist" style="margin-top:var(--space-md)">${order
      .map(
        (id, i) =>
          `<li><span class="no">${i + 1}</span><div><p class="quote">${esc(g[id])}</p>${
            names[id] ? `<p class="owner">${esc(nameOf(id))} 送的</p>` : ''
          }${
            host
              ? `<div class="acts" style="margin-top:var(--space-xs)">${
                  names[id]
                    ? `<button class="btn sm" data-act="giftName" data-id="${esc(id)}" data-d="0">藏起來</button>`
                    : `<button class="btn sm go" data-act="giftName" data-id="${esc(id)}" data-d="1">揭曉是誰</button>`
                }</div>`
              : ''
          }</div></li>`,
      )
      .join('')}</ol>`;
  }
  return h;
}

export function giftFocus() {
  const body = $focus.querySelector('.fg-body');
  const g = gifts();
  const gs = giftShow();
  const names = gs.names || {};
  const order = (gs.order || '')
    .split(',')
    .filter((id) => g[id] !== undefined)
    .concat(Object.keys(g).filter((id) => !(gs.order || '').split(',').includes(id)));
  const k = gs.open ? `o:${order.join(',')}|${Object.keys(names).join(',')}` : `w:${order.length}`;
  if (body.dataset.k === k) return;
  const was = body.dataset.k || '';
  body.dataset.k = k;
  if (!gs.open) {
    body.innerHTML = `<p class="fc-big" style="margin:auto">已收到 ${order.length} 份</p>`;
    return;
  }
  const n = order.length;
  const cols = innerWidth > innerHeight && n > 3 ? 2 : 1;
  body.innerHTML = `<ol class="fg-list" style="--cols:${cols};--fs:min(${cols === 2 ? 3.2 : 5}vw,${Math.max(
    2.2,
    Math.min(5, 60 / Math.ceil(n / cols)),
  ).toFixed(1)}vh)">${order
    .map(
      (id, i) =>
        `<li><b>${i + 1}</b><p>${esc(g[id])}${
          names[id] ? `<span class="owner">${esc(nameOf(id))} 送的</span>` : ''
        }</p></li>`,
    )
    .join('')}</ol>`;
  if (was.startsWith('o:') && was !== k) Sfx.play('sparkle');
}
