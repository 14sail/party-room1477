// 瓶步青雲：誰在推＋拉霸抽要推的東西
import { $focus, APPS, APP_ACT, APP_FORM, S, Sfx, calm, nameOf, players, plays, sNow, write } from '../../room/api.js';
import about from './info.js';
import { esc, fit, sleep, toast } from '../../shared/util.js';

const st = () => plays().bottle || {};

const items = () =>
  (st().items || 'f g h j k')
    .split(/[\s,，、]+/)
    .filter(Boolean)
    .slice(0, 12);
let spun = null;
let who = null;
let spunAt = 0;
APPS.bottle = {
  ...about,
  go: ['btSpin'], // 按了這些，電視就切到遊戲畫面
  keep: ['items'], // 主持人自己設的，重開一局也留著
  art: '<path class="dot" d="M6 76h108"/><g class="slide"><rect x="50" y="40" width="20" height="34" rx="6"/><path d="M56 40V28h8v12"/><path class="a2" d="M50 56h20"/></g><path class="ac blink" d="M18 48h14M12 58h18"/><circle class="f2 blink" style="--d:3" cx="100" cy="60" r="3"/>',
  host() {
    const b = st();
    if (S.drafts.items === undefined) S.drafts.items = items().join(' ');
    return (
      `<p class="sub">誰在推</p><div class="picks">${players()
        .map(
          (p) =>
            `<button class="btn" data-act="btWho" data-id="${esc(p.id)}" aria-pressed="${b.who === p.id}">${esc(
              p.n,
            )}</button>`,
        )
        .join('')}</div>` +
      `<div class="acts"><button class="btn go big-go" data-act="btSpin">抽</button></div>` +
      `<form data-form="btItems"><label class="fld" style="margin-top:var(--space-md)"><span>要推的東西 <span class="soft small">用空白隔開</span></span><input data-draft="items" maxlength="100" autocomplete="off"></label><div class="acts"><button class="btn">存</button></div></form>`
    );
  },
  tv() {
    spun = null;
    who = null;
    return '<div class="fc-page bt"><p class="bt-who"></p><div class="bt-reel" aria-live="polite"><span>？</span></div><ul class="bt-items"></ul></div>';
  },
  update() {
    const b = st();
    const page = $focus.querySelector('.bt');
    if (!page) return;
    const w = b.who && nameOf(b.who) ? b.who : '';
    if (w !== who) {
      who = w;
      page.querySelector('.bt-who').innerHTML = w
        ? `<small>現在推的是</small>${esc(nameOf(w))}`
        : '<small>等主持人選人</small>';
    }
    const its = items();
    const list = page.querySelector('.bt-items');
    if (list.dataset.k !== its.join('|')) {
      list.dataset.k = its.join('|');
      list.innerHTML = its.map((t, i) => `<li data-i="${i}">${esc(t)}</li>`).join('');
    }
    const k = b.t ? `${b.t}:${b.i}` : '';
    if (k === spun) return;
    const first = spun === null;
    spun = k;
    if (k) spin(page, its, b.i, !first || sNow() - b.t < 2500);
  },
};

async function spin(page, its, idx, anim) {
  const reel = page.querySelector('.bt-reel');
  const span = reel.querySelector('span');
  const my = spun;
  const at = ((idx % its.length) + its.length) % its.length;
  const show = (t) => {
    span.textContent = t;
    reel.style.setProperty('--fit', fit(t));
  };
  reel.classList.remove('land');
  page.querySelectorAll('.bt-items li').forEach((li) => li.classList.remove('on'));
  if (anim && !calm.matches && its.length > 1) {
    Sfx.play('roll');
    const t0 = performance.now();
    for (let i = at + 1; performance.now() - t0 < 2400; i++) {
      if (spun !== my || !reel.isConnected) return;
      const p = (performance.now() - t0) / 2400;
      show(its[i % its.length]);
      await sleep(50 + 300 * p * p);
    }
  }
  if (spun !== my || !reel.isConnected) return;
  show(its[at] || '？');
  page.querySelectorAll('.bt-items li').forEach((li) => li.classList.toggle('on', Number(li.dataset.i) === at));
  reel.classList.add('land');
  if (anim) Sfx.play('boom');
}

APP_ACT.btWho = (d) => write({ 'play/bottle/who': d.id });
APP_ACT.btSpin = () => {
  if (Date.now() - spunAt < 2800) {
    toast('還在抽');
    return false;
  }
  spunAt = Date.now();
  return write({ 'play/bottle/t': sNow(), 'play/bottle/i': Math.floor(Math.random() * items().length) });
};

APP_FORM.btItems = async () => {
  const v = (S.drafts.items || '')
    .split(/[\s,，、]+/)
    .filter(Boolean)
    .slice(0, 12);
  if (v.length < 2) {
    toast('至少兩樣');
    return false;
  }
  await write({ 'play/bottle/items': v.join(' ') }, '已存');
};
