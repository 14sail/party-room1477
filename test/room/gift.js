// 交換禮物。
import { $focus } from './page.js';
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { Sfx } from './sound.js';
import { giftShow, gifts, hostPlays, myPid, nameOf, players, role } from './data.js';
import { askBtn } from './render.js';
import { sized } from './focus.js';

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
  const mine = me && (!host || hostPlays());
  if (mine) {
    if (g[me] !== undefined)
      h += `<div class="mine-gift"><p class="quote">${esc(
        g[me],
      )}</p></div><p class="soft small" style="display:flex;gap:6px;align-items:center">${ICON.lock}已送出，${
        gs.open ? '已公布' : host ? '還沒公布' : '等主持人公布'
      }</p>`;
    else if (!gs.open)
      h +=
        '<p class="soft" style="margin-block:var(--space-sm)">寫一句話介紹你的禮物，送出後不能改。</p><form data-form="gift"><textarea id="f-gift" data-draft="gift" maxlength="60" placeholder="例如：冬天的好朋友"></textarea><div class="acts"><button class="btn go">送出</button></div></form>';
  }
  if (host) {
    h += `<p class="soft" style="margin-top:var(${mine ? '--space-xl' : '--space-xs'})">已交 ${Object.keys(g).length} / ${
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
  const size = sized();
  const same = body.dataset.k === k;
  if (same && body.dataset.size === size) return;
  const was = body.dataset.k || '';
  body.dataset.k = k;
  body.dataset.size = size;
  if (!gs.open) {
    body.innerHTML = `<p class="fc-big" style="margin:auto">已收到 ${order.length} 份</p>`;
    return;
  }
  const old = body.querySelector('.fg-list');
  const at = old ? old.scrollTop : 0;
  if (!same)
    body.innerHTML = `<ol class="fg-list">${order
      .map(
        (id, i) =>
          `<li><b>${i + 1}</b><p>${esc(g[id])}${
            names[id] ? `<span class="owner">${esc(nameOf(id))} 送的</span>` : ''
          }</p></li>`,
      )
      .join('')}</ol>`;
  const list = body.firstChild;
  const { per, pages } = fitList(list);
  list.scrollTop = at;
  // 電視放不下就分頁輪播；剛揭曉的那一份要馬上看得到
  if (!old) page = 0;
  const fresh = order.findIndex((id) => names[id] && !shown[id]);
  if (old && fresh >= 0) page = Math.floor(fresh / per);
  shown = names;
  const turn = (to) => {
    page = to % pages;
    [...list.children].forEach((li, i) => (li.hidden = Math.floor(i / per) !== page));
    clearTimeout(timer);
    if (pages > 1) timer = setTimeout(() => list.isConnected && turn(page + 1), 8000);
  };
  turn(page);
  if (was.startsWith('o:') && !same) Sfx.play('sparkle');
}

let page = 0;
let shown = {};
let timer;

// 字從大縮到小，挑第一個每一頁都放得下的。縮到底還放不下：電視多分一頁，手機用捲的
function fitList(list) {
  const li = [...list.children];
  const n = li.length;
  const tv = role() === 'tv';
  const wide = innerWidth > innerHeight && n > 3;
  const min = tv ? Math.max(14, innerHeight / 36) : 16;
  const max = Math.max(min, Math.min(innerWidth * (wide ? 0.032 : 0.05), innerHeight * 0.05));
  const box = list.parentNode.clientHeight;
  for (let pages = 1; ; pages++) {
    const per = Math.ceil(n / pages);
    const fits = () => {
      for (let p = 0; p < pages; p++) {
        li.forEach((x, i) => (x.hidden = Math.floor(i / per) !== p));
        if (list.scrollHeight > box) return false;
      }
      return true;
    };
    for (let fs = max; ; fs = Math.max(min, fs * 0.94)) {
      list.style.setProperty('--fs', `${fs}px`);
      for (const cols of !wide ? [1] : tv ? [2, 3, 4] : [2]) {
        list.style.setProperty('--cols', cols);
        if (fits()) return { per, pages };
      }
      if (fs === min) break;
    }
    if (!tv || per < 2) return { per, pages };
  }
}
