// 瓶步青雲：誰在推＋拉霸抽要推的東西
import {
  $focus,
  APPS,
  APP_ACT,
  APP_FORM,
  S,
  Sfx,
  calm,
  hostPlays,
  members,
  myPid,
  player,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  team,
  teamOf,
  teamPlay,
  teams,
  write,
} from '../../room/api.js';
import about from './info.js';
import { esc, fit, sleep, toast } from '../../shared/util.js';

const st = () => plays().bottle || {};

const split = (t) =>
  t
    .split(/[\s,，、]+/)
    .filter(Boolean)
    .slice(0, 12);
const items = () => split(st().items || '瓶蓋 胡椒罐 寶特瓶 杯墊 面紙包');

const ROLL_MS = 2600; // 拉霸轉多久；轉完手機和主持人才看得到抽到什麼
const rolling = () => sNow() - st().t < ROLL_MS;
const now = () => player(st().who);

// 清單裡的下一個，到底了從頭；找不到現在這個就從第一個開始
const after = (list, id) => list[(list.findIndex((x) => x.id === id) + 1) % list.length];
// 這隊這次輪到誰：照出場順序，接在上次推的人後面
const nextIn = (tid) => after(members(tid), (st().last || {})[tid]);
const upNext = () => {
  const id = (now() || {}).id;
  if (!teamPlay()) return after(players(), id);
  const t = after(
    teams().filter((x) => members(x.id).length),
    teamOf(id),
  );
  return t && nextIn(t.id);
};

// 名字前面加隊伍（隊伍玩才有）
const whoHtml = (p) => {
  const t = teamPlay() && team(teamOf(p.id));
  return `${t ? `<span class="chip tc${t.o}">${shape(t.o)}${esc(t.n)}</span> ` : ''}${esc(p.n)}`;
};
// 主持人和玩家手機看的狀態
const stateHtml = () => {
  const b = st();
  const p = now();
  const n = upNext();
  const mine = p && p.id === myPid();
  let h = `<div class="big-host"><p class="turn${mine ? ' me' : ''}">${
    !p ? (hostPlays() ? '選誰先推' : '等主持人選人') : mine ? '輪到你推！' : `${whoHtml(p)} 推`
  }</p>`;
  if (p) h += `<p class="q">${!b.t ? '還沒抽' : rolling() ? '抽選中' : esc(items()[b.i % items().length])}</p>`;
  return `${h}${n ? `<p class="soft small">下一個：${esc(n.n)}</p>` : ''}</div>`;
};

// 點名字換誰推
function picksHtml() {
  const id = (now() || {}).id;
  const btn = (act, x, on, cls, icon) =>
    `<button class="btn${cls}" data-act="${act}" data-id="${esc(x.id)}" aria-pressed="${on}">${icon}${esc(
      x.n,
    )}</button>`;
  const people = (act, list) =>
    `<div class="picks">${list.map((p) => btn(act, p, p.id === id, '', '')).join('')}</div>`;
  if (!teamPlay()) return `<p class="sub">誰在推</p>${people('btWho', players())}`;
  const tid = id && teamOf(id);
  return `<p class="sub">哪一隊推</p><div class="picks">${teams()
    .filter((t) => members(t.id).length)
    .map((t) => btn('btTeam', t, t.id === tid, ` tc${t.o}`, shape(t.o)))
    .join('')}</div>${tid ? `<p class="sub">這次換誰推</p>${people('btSub', members(tid))}` : ''}`;
}

// 品項欄位：沒改過就跟著資料庫，改了還沒存的留著
let loaded;
const typed = () => {
  const el = document.querySelector('[data-draft=items]');
  if (el) S.drafts.items = el.value; // 以輸入框當下的字為準
  return S.drafts.items !== loaded;
};
// 要一起寫進去的品項；少於兩樣回 null。抽到的只記第幾個，清單換了就對不上，所以清掉
function itemsWrite() {
  const v = split(S.drafts.items || '');
  if (v.length < 2) {
    toast('至少兩樣');
    return null;
  }
  return { 'play/bottle/items': v.join(' '), 'play/bottle/t': null, 'play/bottle/i': null };
}
async function save(w, okText) {
  const ok = await write(w, okText);
  if (ok && w['play/bottle/items']) S.drafts.items = loaded = w['play/bottle/items'];
  return ok;
}

let heard = null;
let rolled = 0;
let spun = null;
let who = null;
let rollTimer;
APPS.bottle = {
  ...about,
  go: ['btSpin', 'btNext'], // 按了這些，電視就切到遊戲畫面
  keep: ['items'], // 主持人自己設的，重開一局也留著
  art: '<path class="dot" d="M6 76h108"/><g class="slide"><rect x="50" y="40" width="20" height="34" rx="6"/><path d="M56 40V28h8v12"/><path class="a2" d="M50 56h20"/></g><path class="ac blink" d="M18 48h14M12 58h18"/><circle class="f2 blink" style="--d:3" cx="100" cy="60" r="3"/>',
  // 第一次抽之前，或這一次抽完
  idle() {
    return !st().on || !!st().t;
  },
  setup() {
    if (S.drafts.items === loaded) S.drafts.items = loaded = items().join(' ');
    return '<form data-form="btItems"><label class="fld" style="margin-top:var(--space-md)"><span>要推的東西 <span class="soft small">用空白隔開</span></span><input data-draft="items" maxlength="100" autocomplete="off"></label><div class="acts"><button class="btn">存</button></div></form>';
  },
  next() {
    const n = upNext();
    if (!n)
      return {
        act: 'btNext',
        label: teamPlay() ? '隊伍裡還沒有人' : '還沒有名單',
        disabled: true,
        tip: teamPlay() ? '先到「設定」分隊' : '先到「設定」加名單',
      };
    if (!now()) return { act: 'btNext', label: '選第一個人' };
    if (!st().t)
      return {
        act: 'btSpin',
        label: '抽',
        alt: { act: 'btNext', label: '換下一個', hold: now().id === myPid() && '輪到你，確定？' },
      };
    if (rolling()) return { act: 'btSpin', label: '抽選中', disabled: true, tip: '等它停下來' };
    return { act: 'btNext', label: '換下一個', alt: { act: 'btSpin', label: '再抽' } };
  },
  result() {
    const { t } = st();
    const p = now();
    return t && p && !rolling()
      ? { key: `${t}:${p.id}`, p: [p.id], t: [teamOf(p.id)].filter(Boolean), word: '推', tip: '推完再加分' }
      : null;
  },
  watch: () => stateHtml() + (hostPlays() ? picksHtml() : ''),
  host: () => stateHtml() + picksHtml(),
  tv() {
    spun = null;
    who = null;
    return '<div class="fc-page bt"><p class="bt-who"></p><div class="bt-reel" aria-live="polite"><span>？</span></div><ul class="bt-items"></ul></div>';
  },
  update() {
    const b = st();
    const page = $focus.querySelector('.bt');
    if (!page) return;
    const p = now();
    const w = p ? `<small>現在推的是</small>${whoHtml(p)}` : '<small>等主持人選人</small>';
    if (w !== who) {
      who = w;
      page.querySelector('.bt-who').innerHTML = w;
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
    else {
      // 換人了，等下一次抽
      page.querySelector('.bt-reel').classList.remove('land');
      page.querySelector('.bt-reel span').textContent = '？';
      page.querySelectorAll('.bt-items li').forEach((li) => li.classList.remove('on'));
    }
  },
  // 轉完了，手機畫面補重畫一次。沒電視時主持人手機也要出聲（電視的在 spin，跟著畫面停）
  onRoom() {
    const t = st().t || 0;
    if (heard !== null && t !== heard && rolling() && role() !== 'tv') {
      rolled = t;
      Sfx.play('roll');
    }
    heard = t;
    clearTimeout(rollTimer);
    if (!rolling()) return;
    rollTimer = setTimeout(
      () => {
        if (rolled === t) Sfx.play('boom'); // 轉到一半才進來的不補播
        refresh();
      },
      ROLL_MS + 50 - (sNow() - t),
    );
  },
};

async function spin(page, its, idx, anim) {
  const reel = page.querySelector('.bt-reel');
  const span = reel.querySelector('span');
  const my = spun;
  const tv = role() === 'tv';
  const at = ((idx % its.length) + its.length) % its.length;
  const show = (t) => {
    span.textContent = t;
    reel.style.setProperty('--fit', fit(t));
  };
  reel.classList.remove('land');
  page.querySelectorAll('.bt-items li').forEach((li) => li.classList.remove('on'));
  if (anim && !calm.matches && its.length > 1) {
    if (tv) Sfx.play('roll');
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
  if (anim && tv) Sfx.play('boom');
}

// 換人推：上一個抽到的清掉
const turnTo = (p) => {
  if (!p) return false;
  if (rolling()) {
    toast('還在抽');
    return false;
  }
  const more = typed() ? itemsWrite() : {};
  if (!more) return false;
  const tid = teamOf(p.id);
  return save({
    ...more,
    'play/bottle/who': p.id,
    'play/bottle/t': null,
    'play/bottle/i': null,
    ...(tid ? { [`play/bottle/last/${tid}`]: p.id } : {}),
  });
};
APP_ACT.btWho = (d) => turnTo(player(d.id));
APP_ACT.btTeam = (d) => turnTo(nextIn(d.id));
APP_ACT.btNext = () => turnTo(upNext());
// 同一隊換人（有人不推）：抽到的不變
APP_ACT.btSub = (d) => write({ 'play/bottle/who': d.id, [`play/bottle/last/${teamOf(d.id)}`]: d.id });
APP_ACT.btSpin = () => {
  if (rolling()) {
    toast('還在抽');
    return false;
  }
  const more = typed() ? itemsWrite() : {};
  if (!more) return false;
  const list = more['play/bottle/items'] ? split(more['play/bottle/items']) : items();
  return save({
    ...more,
    'play/bottle/on': true,
    'play/bottle/t': sNow(),
    'play/bottle/i': Math.floor(Math.random() * list.length),
  });
};

APP_FORM.btItems = async () => {
  const w = itemsWrite();
  if (!w) return false;
  if (rolling()) {
    toast('還在抽');
    return false;
  }
  await save(w, '已存');
};
