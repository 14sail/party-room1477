// 轟隆隆（海戰棋）：先擺船，再輪流開砲，先打沉對方全部的船就贏。算式在 fleet.js。
// 誰的船在哪只給自己那一邊看（只主持的人也看得到）；沉了才放進別人的 HTML
import { serverTimestamp } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  S,
  Sfx,
  askBtn,
  avOf,
  canPeek,
  capOnly,
  hostPlays,
  info,
  members,
  myPid,
  nameOf,
  player,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sure,
  team,
  teamName,
  teamOf,
  teamPlay,
  teams,
  whilePlaying,
  whyNot,
  write,
} from '../../room/api.js';

import about from './info.js';
import { pic } from './art.js';
import {
  LENS,
  build,
  cellsOf,
  fleetOf,
  fold,
  moved,
  seaOf,
  shipAt,
  shipsOf,
  shotsOf,
  shuffled,
  turned,
} from './fleet.js';
import { $, esc, store, toast } from '../../shared/util.js';

// 時間（毫秒）
const GAP = 3000; // 每一發之後留給動畫，這段時間不能發射
const FLY = 900; // 砲彈飛多久才知道有沒有中
const SHOW = 1200; // 動畫至少要剩這麼多才值得飛；資料來得太晚就直接看結果
const IDLE = 6; // 連續幾次沒人打，提醒主持人
const STUCK = 60000; // 等同一個人這麼久，教主持人放開他
const TWICE = 600; // 剛換畫面這麼短的時間內，點到小張的海當作連按「發射」

const st = () => plays().boom || {};
const cfg = () => ({ n: 8, again: 1, len: 0, ...st().cf });
const sides = (c) => (c.sides ? [c.sides[0], c.sides[1]] : []);
const isTeam = (c) => c.sides[0].k === 't';

// ---- 現在在做什麼 ----

let seen = null; // 最新的一發，和這支手機什麼時候看到它。fresh 是親眼看到打出來的；重新整理後不補播舊的
let stage = null; // 現在這個階段從什麼時候開始
let still = null; // 等同一件事等多久了（換人、換一發、有人按「好了」就重算）
let mem = null; // 這支手機這一局當過哪一邊，見 oldSide()

// s：none 還沒開、place 擺船、lost 船不見了、open 開戰、fly 砲彈在飛、land 看結果、late 時間到換人、aim 輪到人打、over 結束
function look() {
  const c = st();
  const t = sNow();
  // 換一局：上一局留下的選擇不算，才會先後對調（這一局不算時寫回去的，要到下一局開了才清）
  if (c.t && (!mem || mem.t !== c.t)) {
    ['bma', 'bmb'].forEach((k) => delete S.drafts[k]);
    const [at, side] = (store.get(memKey()) || '').split(':');
    mem = { t: c.t, side: Number(at) === c.t && side ? Number(side) : null };
  }
  oldSide(c);
  const f = c.sides && c.shot ? fold(c, t) : null;
  const last = f ? f.last : { i: -1, c: -1 };
  if (!seen || seen.t !== c.t || seen.i !== last.i || seen.c !== last.c)
    seen = {
      t: c.t,
      i: last.i,
      c: last.c,
      at: Date.now(),
      fresh: !!seen && (seen.t === c.t ? last.i >= seen.i : last.i <= 0),
    };
  let s = c.sides ? 'place' : 'none';
  if (f) {
    const end = last.at + (c.gap || GAP);
    const fly = seen.fresh && Date.now() - seen.at < FLY && t < end - SHOW;
    if (c.end) s = 'over';
    else if ([0, 1].some((i) => !fleetOf(c, i).b))
      s = 'lost'; // 開始和重擺剛好同時按
    else if (last.i && t < end) s = fly ? 'fly' : 'land';
    else if (f.over) s = 'over';
    else if (t < f.from) s = f.w ? 'late' : 'open';
    else s = 'aim';
  }
  const turn = `${c.t}:${last.i}:${f ? f.w : 0}`; // 換一發或換一次手就不同
  const k = `${turn}:${s}`;
  if (!stage || stage.k !== k) stage = { k, at: stage ? Date.now() : -Infinity };
  const w = s === 'place' ? `${c.t}:${!!fleetOf(c, 0).ok}:${!!fleetOf(c, 1).ok}` : turn;
  if (!still || still.k !== w) still = { k: w, at: Date.now() };
  return { s, f, last, turn, k, upto: s === 'fly' ? last.i - 1 : last.i };
}
// 這個階段演多久了：手機常常整頁重畫，動畫要接著演；一進來就在這個階段的，當成早就演完
const since = () => `--t:${Math.max(-1e7, stage.at - Date.now())}ms;${beat()}`;
// 一直重複的動畫（海浪、煙、跳舞）：重畫時接著同一拍，不會跳一下
const beat = () => `--g:-${Date.now() % 60000}ms`;

// 最新一發的結果
function result(c, x) {
  const s = 1 - x.last.s;
  const k = shipAt(c, s, x.last.c);
  return k === null ? 'miss' : seaOf(c, s).sunk.includes(k) ? 'sunk' : 'hit';
}

// 正在挨打的那一邊；結束後是輸的那一邊
const under = (x) =>
  ['fly', 'land'].includes(x.s) || x.f.win === 'd' ? 1 - x.last.s : 1 - (x.f.over ? x.f.win : x.f.side);

const paused = (x) => ['late', 'aim'].includes(x.s) && x.f.w >= IDLE;
const left = (c, x) => (c.len && x.s === 'aim' ? String(Math.max(1, Math.ceil((x.f.to - sNow()) / 1000))) : '');

// ---- 誰是誰 ----

const sideName = (c, s) => {
  const { k, id } = sides(c)[s];
  return (k === 'p' ? nameOf(id) : teamName(id)) || '已離開';
};
// 隊伍玩時給隊色（--tc），個人玩沒有
const tint = (c, s) => {
  const t = isTeam(c) && team(sides(c)[s].id);
  return t ? ` tc${t.o}` : '';
};
// 隊伍的圖形（圓、方、三角、星）：不靠顏色也分得出是哪一隊
const badge = (c, s) => {
  const t = isTeam(c) && team(sides(c)[s].id);
  return t ? shape(t.o) : '';
};
// 我在哪一邊；都不是就 -1
const mySide = (c) => {
  const me = myPid();
  return me ? sides(c).findIndex((x) => x.id === (x.k === 'p' ? me : teamOf(me))) : -1;
};

// 這支手機這一局第一次當的那一邊；下場玩但沒上場是 -1，都沒有是 null。
// 記在手機裡：換成對手的名字、取消下場、重新整理，都看不到另一邊的船
const memKey = () => `bm-side-${S.code}`;
function oldSide(c) {
  if (!c.sides || !mem || mem.t !== c.t) return null;
  const me = mySide(c);
  // 開打後看 crew：按「開始」那一刻兩邊各有哪幾支手機。之後才進來的（別支手機、無痕視窗）選了誰的名字都不算。
  // 兩邊都沒手機時 crew 是空的，資料庫不會存，所以看 shot 才知道開打了沒
  const at = c.shot ? c.crew?.[S.uid] : me >= 0 ? me : undefined;
  const now = at ?? (me >= 0 || hostPlays() ? -1 : null);
  if (now !== null && (mem.side === null || (mem.side < 0 && now >= 0))) {
    mem.side = now;
    store.set(memKey(), `${c.t}:${now}`);
  }
  // 擺船時換過邊、開打時在另一邊：兩邊的船都可能看過，都不給看
  return c.shot && mem.side >= 0 && at >= 0 && at !== mem.side ? -1 : mem.side;
}
const seeShips = (c, s) => {
  const old = oldSide(c);
  return old === null ? canPeek() : old === Number(s); // 按鈕上的 data-id 是字串
};
// 現在的身分本來看得到，但這一局玩過，所以不給看
const blind = (c) => {
  const old = oldSide(c);
  if (old === null || (old >= 0 && mySide(c) === old)) return '';
  if (mySide(c) >= 0) return old >= 0 ? '你換過邊，看不到這邊的船' : mem.side >= 0 ? '你換過邊，看不到船' : '開打後才加入，看不到船';
  return canPeek() ? `你玩過這局，看不到${old < 0 ? '' : '對方的'}船` : '';
};
// 兩邊現在各有哪幾支手機：{ 手機的 uid: 哪一邊 }
const crewOf = (c) =>
  Object.fromEntries(
    players()
      .filter((p) => p.by)
      .map((p) => [p.by, sides(c).findIndex((x) => x.id === (x.k === 'p' ? p.id : p.team))])
      .filter(([, s]) => s >= 0),
  );
const hasPhone = (id) => !!(player(id) || {}).by;

// 這一邊由誰擺船；沒有人有手機是空的，主持人幫忙。跟資料庫規則同一套
function placer(c, s) {
  const { k, id } = sides(c)[s];
  if (k === 'p') return hasPhone(id) ? id : '';
  const list = members(id).filter((p) => p.by);
  const pick = (pid) => list.find((p) => p.id === pid);
  return (pick((team(id) || {}).cap) || pick(fleetOf(c, s).p) || list[0] || { id: '' }).id;
}
const canPlace = (c, s) => {
  if (c.shot || fleetOf(c, s).ok || role() === 'tv') return false;
  const p = placer(c, s);
  return seeShips(c, s) && (p ? p === myPid() : canPeek());
};
// 該我擺、但不能看位置：只有「幫他擺好」一顆
const canHelp = (c, s) => {
  if (c.shot || fleetOf(c, s).ok || canPlace(c, s)) return false;
  const p = placer(c, s);
  return p ? p === myPid() : role() === 'host';
};
const ready = (c) => !!(fleetOf(c, 0).ok && fleetOf(c, 1).ok);

function moverOf(c, { side, turns }) {
  const { k, id } = sides(c)[side];
  if (k === 'p') return player(id) ? id : '';
  const list = members(id);
  const cap = c.how === 'cap' && list.find((p) => p.id === (team(id) || {}).cap);
  return cap ? cap.id : list.length ? list[turns[side] % list.length].id : '';
}
const myTurn = (c, x) => x.s === 'aim' && !!myPid() && moverOf(c, x.f) === myPid();
// 主持人可以代打；自己也下場玩的話，只能幫沒有手機的人打
const canFire = (c, x) =>
  x.s === 'aim' && (myTurn(c, x) || (role() === 'host' && (!hostPlays() || !hasPhone(moverOf(c, x.f)))));

// 輪到的人沒有手機（或那邊沒有人了），主持人幫他打
const helping = (c, x) => canFire(c, x) && !hasPhone(moverOf(c, x.f));

// 等太久：對方手機可能沒電或人走了。只主持的本來就能代打，其他情況要到「設定」放開他的手機
function stuck(c, x) {
  if (role() !== 'host' || Date.now() - still.at < STUCK) return '';
  const free = '沒回應？到「設定」放開他';
  if (x.s === 'place') return ready(c) || [0, 1].some((s) => canPlace(c, s) || canHelp(c, s)) ? '' : free;
  if (x.s !== 'aim' || c.len || myTurn(c, x) || !hasPhone(moverOf(c, x.f))) return '';
  return canFire(c, x) ? '沒回應？你幫他打' : free;
}

// 為什麼不能按：看這一局開始時定下來的打法，不看現在的設定
const why = (c) => {
  const me = myPid();
  const s = mySide(c);
  if (s < 0) return me && (!isTeam(c) || teamOf(me)) ? '' : whyNot();
  const { cap } = (isTeam(c) && c.how === 'cap' && team(sides(c)[s].id)) || {};
  return cap && cap !== me && teamOf(cap) === sides(c)[s].id ? `這一場由小隊長${nameOf(cap)}按` : '';
};

// 只有我這一隊做的記號：[[玩家, 格子], …]
const notesOf = (c, s) =>
  Object.entries((c.note || [])[s] || {}).filter(([p, cell]) => cell !== null && teamOf(p) === sides(c)[s].id);

// ---- 海 ----

const pos = (n, c) => `--x:${c % n};--y:${Math.floor(c / n)}`;
const where = (n, c) => `第 ${Math.floor(c / n) + 1} 排第 ${(c % n) + 1} 格`;
const WAVES = `<span class="bm-waves">${pic('waves')}</span>`;
const shipCls = (b, more) => `bm-ship${b.d ? ' v' : ''} ${more}`;
const shipPos = (n, b) => `${pos(n, b.c)};--l:${b.l}`;

// 小船員。站在兩格中間，才不會擋到被打的記號
const crew = (l, body) =>
  Array.from(
    { length: l },
    (_, i) => `<span class="bm-crew" style="--i:${i}">${typeof body === 'string' ? pic(body) : body(i)}</span>`,
  ).join('');
const boat = (l, mood) => `<span class="bm-hull">${pic(`s${l}`)}</span>${mood ? crew(l - 1, mood) : ''}`;

// 打到的那一格：沒中噴水花，七次裡有三次噴出東西；打中爆炸、船員亂跑（每次都一樣，看不出船的方向）
const JUNK = { 1: 'fish', 3: 'duck', 5: 'shoe' };
const FX = {
  miss: (v) => pic('splash') + (JUNK[v] ? `<span class="bm-junk">${pic(JUNK[v])}</span>` : ''),
  hit: () => pic('bang') + crew(3, 'panic'),
  sunk: () => '', // 爆炸在 show() 裡
};

// 坐鴨子舉白旗的是第 s 邊玩家自己選的角色：隊伍輪流放隊員，都沒選就用小船員
const faces = (c, s) => {
  const { k, id } = sides(c)[s];
  return (k === 'p' ? [id] : members(id).map((p) => p.id)).map(avOf).filter(Boolean);
};
const ducks = (c, s, l) => {
  const list = faces(c, s);
  return crew(l, list.length ? (i) => `<span class="bm-pal">${list[i % list.length]}${pic('raft')}</span>` : 'float');
};
// 開局就把角色圖抓好，擊沉時才不會慢一拍
const preload = (c) =>
  c.sides ? `<span class="bm-load" aria-hidden="true">${[0, 1].flatMap((s) => faces(c, s)).join('')}</span>` : '';

// 擊沉的大動畫：蓋在海上演完就不見
const show = (c, x) => {
  const l = lastLen(c, x);
  return `<span class="bm-show" style="--l:${l}" aria-hidden="true">${pic('bang')}<span class="bm-boat">${boat(
    l,
    'panic',
  )}</span><span class="bm-tide">${pic('waves')}</span>${ducks(c, 1 - x.last.s, 3)}</span>`;
};

// 蓋在整片海上的一幕，只看結果、不看船在哪：贏的整隊跳舞、輸的只剩鴨子、平手舉白旗；電視擺船時是船員在忙
const SCENE = {
  win: (c) =>
    LENS[c.n].map((l, i) => `<span class="bm-boat" style="--l:${l};--i:${i}">${boat(l, 'party')}</span>`).join(''),
  lose: () => `<span class="bm-duck">${pic('duck')}<b>呱</b></span>`,
  draw: (c, s) => ducks(c, s, 1),
  busy: () => crew(3, 'panic'),
  ok: () => crew(3, 'party'),
};
const scene = (k, c, s) => `<span class="bm-end ${k}" aria-hidden="true">${SCENE[k](c, s)}</span>`;
// 船不見了：空空的海只剩一隻鴨子
const LOST_SEA = `<span class="bm-sea" style="--n:8" aria-hidden="true">${WAVES}${scene('lose')}</span>`;
const ending = (x, s) => (x.s !== 'over' ? '' : x.f.win === 'd' ? 'draw' : x.f.win === s ? 'win' : 'lose');

// 第 s 邊的海。act 是點格子要做的事；沒沉的船只有 seeShips 才放進 HTML；tv 一律不放
function sea(c, s, x, { act = '', tv = false } = {}) {
  const { n } = c;
  const { got, sunk } = seaOf(c, s, x.upto);
  const here = ['fly', 'land'].includes(x.s) && x.last.s === 1 - s ? x.last.c : -1;
  const kind = here >= 0 && x.s === 'land' ? result(c, x) : '';
  const me = tv ? -1 : mySide(c);
  const mate = {};
  if (me === 1 - s && isTeam(c) && x.f && !x.f.over)
    notesOf(c, me).forEach(([p, i]) => (mate[i] = mate[i] || []).push(p));
  const aimed = act === 'bmAim' ? aimAt(x) : -1;
  const { m = {} } = fleetOf(c, s);
  const mark = (i) => pic(got[i] === 'miss' ? 'ring' : sunk.includes(m[i]) ? 'skull' : 'fire', 'bm-mark');
  const cells = Array.from({ length: n * n }, (_, i) => {
    const cls = `bm-c${got[i] ? ` ${got[i]}` : ''}${i === here ? (x.s === 'fly' ? ' fly' : ' new') : ''}${
      i === aimed ? ' aim' : ''
    }`;
    const who = !got[i] && mate[i];
    const note = who
      ? `<b class="bm-note${who.includes(myPid()) ? ' me' : ''}">${esc([...nameOf(who[0])][0] || '')}${
          who.length > 1 ? who.length : ''
        }</b>`
      : got[i]
        ? mark(i) + (got[i] === 'hit' && !sunk.includes(m[i]) ? pic('puff', 'bm-smoke') : '')
        : '';
    const inside = note + (i === aimed ? pic('aim', 'bm-mark') : '');
    return act && !got[i]
      ? `<button class="${cls}" data-act="${act}" data-d="${i}" aria-label="${where(n, i)}" aria-pressed="${
          act === 'bmAim' ? i === aimed : !!who && who.includes(myPid())
        }">${inside}</button>`
      : `<i class="${cls}">${inside}</i>`;
  }).join('');
  const lastShip = kind === 'sunk' ? shipAt(c, s, here) : -1;
  const ships = shipsOf(fleetOf(c, s))
    .map((b, k) => {
      const down = sunk.includes(k);
      if (!down && (tv || !seeShips(c, s))) return '';
      const hurt = !down && cellsOf(n, b).some((i) => got[i]);
      return `<span class="${shipCls(b, down ? `sunk${k === lastShip ? ' new' : ''}` : 'own')}" style="${shipPos(n, b)}">${boat(
        b.l,
        down ? '' : hurt ? 'panic' : 'sailor',
      )}</span>`;
    })
    .join('');
  // 砲彈（正在飛），或打到的那一格（撲通、爆炸、擊沉）。--from 是從哪一邊飛來
  const fx =
    here < 0
      ? ''
      : `<span class="${x.s === 'fly' ? 'bm-shell' : `bm-fx ${kind}`}" style="${pos(n, here)};--from:${
          s ? -1 : 1
        }" aria-hidden="true">${x.s === 'fly' ? pic('bomb') : FX[kind](x.last.i % 7)}</span>${
          kind === 'sunk' && !tv ? show(c, x) : ''
        }`;
  const end = ending(x, s) || (tv && x.s === 'place' ? (fleetOf(c, s).ok ? 'ok' : 'busy') : '');
  return `<span class="bm-sea s${s}${tint(c, s)}${act ? ' on' : ''}" style="--n:${n}" role="${act ? 'group' : 'img'}" aria-label="${esc(
    sideName(c, s),
  )}的海，剩 ${LENS[n].length - sunk.length} 艘">${WAVES}${badge(c, s)}${cells}${ships}${fx}${end ? scene(end, c, s) : ''}</span>`;
}

const shipsLeft = (c, s, x) => LENS[c.n].length - seaOf(c, s, x.upto).sunk.length;
const seaTitle = (c, s) => {
  const me = mySide(c);
  return me !== s ? `${esc(sideName(c, s))}的海` : isTeam(c) ? '我們的海' : '我的海';
};
const caption = (c, s, x) =>
  `<span class="bm-cap${tint(c, s)}">${badge(c, s)}<b>${seaTitle(c, s)}</b><span>剩 ${shipsLeft(c, s, x)} 艘</span></span>`;

const soft = (t) => (t ? `<p class="soft bm-tip">${esc(t)}</p>` : '');

// ---- 擺船 ----

let spun = {}; // 剛轉方向的船，演一次轉過去
const shipBtn = (c, s) => (b, k) => {
  const ago = spun.id === `${s}:${k}` ? Date.now() - spun.at : Infinity;
  return `<button class="${shipCls(b, `own${ago < 400 ? ' spin' : ''}`)}" style="${shipPos(c.n, b)}${
    ago < 400 ? `;--r:-${ago}ms` : ''
  }" data-act="bmTurn" data-id="${s}" data-d="${k}" aria-label="${
    b.l
  } 格的船，在${where(c.n, b.c)}，點一下轉方向">${boat(b.l, 'sailor')}</button>`;
};

function putHtml(c, s) {
  const cells = '<i class="bm-c"></i>'.repeat(c.n * c.n);
  const ships = shipsOf(fleetOf(c, s));
  const off = ships.length ? '' : ' disabled';
  return `<span class="bm-cap${tint(c, s)}">${badge(c, s)}<b>${seaTitle(c, s)}</b><span class="bm-hint">拖船，點一下轉方向</span></span><span class="bm-sea bm-put s${s}${tint(c, s)}" data-s="${s}" style="--n:${
    c.n
  }" role="group" aria-label="擺船">${WAVES}${badge(c, s)}${cells}${ships
    .map(shipBtn(c, s))
    .join(
      '',
    )}</span><div class="bm-acts"><button class="btn" data-act="bmMix" data-id="${s}"${off}>重擺</button><button class="btn go" data-act="bmOk" data-id="${s}"${off}>好了</button></div>`;
}

function placeView(c, x) {
  const list = [0, 1];
  const mine = list.filter((s) => canPlace(c, s));
  const me = mySide(c);
  const host = role() === 'host';
  const say = ready(c)
    ? host
      ? '按「開始」'
      : '等主持人開始'
    : mine.length
      ? '把船藏好'
      : me >= 0 && canHelp(c, me)
        ? '按「幫他擺好」'
        : me >= 0 && fleetOf(c, me).ok
          ? '好了，等對方'
          : me >= 0 && placer(c, me)
            ? `${nameOf(placer(c, me))} 在擺船`
            : '擺船中';
  const row = (s) => {
    const { ok } = fleetOf(c, s);
    return `<li class="item"><span class="who"><b>${esc(sideName(c, s))}</b></span>${
      canHelp(c, s)
        ? `<button class="btn sm" data-act="bmHelp" data-id="${s}">幫他擺好</button>`
        : `<span class="tag${ok ? ' on' : ''}">${ok ? '好了' : '擺船中'}</span>`
    }</li>`;
  };
  const other = list.filter((s) => !mine.includes(s) && seeShips(c, s) && shipsOf(fleetOf(c, s)).length);
  return `<p class="bm-say">${esc(say)}</p>${soft(stuck(c, x))}${soft(blind(c))}${mine.map((s) => putHtml(c, s)).join('')}<ul class="bm-who">${list
    .map(row)
    .join('')}</ul>${other.map((s) => `<div class="bm-mini">${caption(c, s, x)}${sea(c, s, x)}</div>`).join('')}`;
}

// ---- 對戰 ----

let aim = {}; // 瞄準的格子：{ k 哪一輪, c }，換手就不算
let flip = ''; // 沒輪到的人點了小張的海，這一輪改看那一張
let firing = ''; // 正在存哪一發

const aimAt = (x) => (aim.k === x.turn ? aim.c : -1);

const LOST = '船不見了，按「這局不算」';
const SAY = { miss: '撲通，沒中', hit: '打中了！', sunk: '擊沉！' };
// 被打的那一邊看到的
const HURT = { hit: '被打中了！', sunk: '被擊沉了！' };
// 人名和隊名分開，樣式才好排；電視上隊名已經在海的上面
const mover = (c, x, tv) => {
  const { side } = x.f;
  const n = nameOf(moverOf(c, x.f));
  return `<span class="bm-w-name">${esc(n || sideName(c, side))}</span>${
    n && isTeam(c) && !tv ? `<span class="bm-w-team${tint(c, side)}">（${esc(sideName(c, side))}）</span>` : ''
  }`;
};

// 現在的一句話（電視、主持人、玩家共用）。cls 給樣式用，name 太長會變成「…」
function say(c, x, tv) {
  const line = (t, cls, name, end = '') =>
    `<p class="bm-say ${cls}">${cls === 'me' ? pic('cannon') : ''}${esc(t)}${
      name ? `<span class="bm-w-name">${esc(name)}</span>${end}` : ''
    }</p>`;
  if (x.s === 'lost') return line(role() === 'host' && !tv ? LOST : '等主持人', 'lost');
  if (x.s === 'open') return line('開戰！', 'open');
  if (x.s === 'fly') return line('', 'fly', nameOf(x.last.p) || sideName(c, x.last.s), ' 開砲！');
  if (x.s === 'land') {
    const r = result(c, x);
    return !tv && HURT[r] && mySide(c) === 1 - x.last.s ? line(HURT[r], `${r} hurt`) : line(SAY[r], r);
  }
  if (x.s === 'late') return line('時間到，換 ', 'late', sideName(c, x.f.side));
  if (x.s === 'over')
    return (
      (x.f.win === 'd' ? line('平手！', 'over') : line('', 'over', sideName(c, x.f.win), ' 贏了！')) +
      (c.end ? `<p class="bm-sub">打中 ${x.f.hits.join(' 比 ')} 格</p>` : '')
    );
  if (!tv && myTurn(c, x)) return line('輪到你開砲！', 'me');
  const help = !tv && helping(c, x);
  return `<p class="bm-say aim">${help ? '幫' : '輪到'} ${mover(c, x, tv)}${help ? ' 開砲' : ''}</p>`;
}
const hurry = (v) => (v && Number(v) <= 3 ? ' hurry' : '');
const timer = (c, x) => {
  const v = left(c, x);
  return v ? `<b class="bm-left${hurry(v)}">${v}</b>` : '';
};

const canNote = (c, x) => isTeam(c) && mySide(c) >= 0 && x.s !== 'over' && !canFire(c, x);

function battleView(c, x) {
  if (x.s === 'lost') return say(c, x) + LOST_SEA;
  const fire = canFire(c, x);
  const me = mySide(c);
  const hit = x.s !== 'over' || (x.f.win === 'd' && me < 0) ? under(x) : me < 0 ? x.f.win : me; // 結束後先看自己的，旁邊的人看贏的
  const big = !fire && flip === x.turn ? 1 - hit : hit;
  const note = canNote(c, x) && big !== mySide(c);
  const wait =
    stuck(c, x) || (!fire ? why(c) : myTurn(c, x) || helping(c, x) ? '' : `等 ${nameOf(moverOf(c, x.f))} 的手機打`);
  const at = aimAt(x);
  const btn = !fire
    ? ''
    : `<button class="btn go bm-fire" data-act="bmFire"${at < 0 || firing === x.turn ? ' disabled' : ''}>${
        firing === x.turn ? '發射中' : at < 0 ? '先點一格' : '發射'
      }</button>`;
  const small = `${caption(c, 1 - big, x)}${sea(c, 1 - big, x)}`;
  return `<div class="bm-head">${say(c, x)}${timer(c, x)}</div>${
    role() === 'host' && paused(x) ? `<p class="banner info bm-pause">${pic('zzz')}暫停中，大家都沒打</p>` : ''
  }${caption(c, big, x)}${sea(c, big, x, { act: fire ? 'bmAim' : note ? 'bmNote' : '' })}${btn}${
    x.s === 'aim' ? soft(wait) : ''
  }${note ? soft('點一格做記號，隊友看得到') : ''}${x.s === 'over' ? '' : soft(blind(c))}${
    fire || x.s === 'fly' || x.s === 'land'
      ? `<div class="bm-mini">${small}</div>`
      : `<button class="bm-mini" data-act="bmFlip" aria-label="放大${seaTitle(c, 1 - big)}">${small}</button>`
  }`;
}

const view = (c, x) =>
  `<div class="bm bm-${x.s}" style="${since()}">${(c.shot ? battleView : placeView)(c, x)}${preload(c)}</div>`;

// ---- 設定與下一步 ----

// 選好的兩邊，前面的先打。沒選過就用上一局的，先後對調；剛好兩隊就是這兩隊
function pair() {
  const isT = teamPlay();
  const ids = (isT ? teams() : players()).map((x) => x.id);
  const last = sides(st()).reverse();
  return ['bma', 'bmb'].map((k, i) => {
    const d = S.drafts[k];
    if (d === '') return ''; // 自己選回空的
    if (d && !ids.includes(d)) delete S.drafts[k]; // 那個人或那隊不在了：選單改回預設的，不能空白
    const old = last[i] && last[i].k === (isT ? 't' : 'p') ? last[i].id : '';
    return [S.drafts[k], old, isT && ids.length === 2 ? ids[i] : ''].find((x) => ids.includes(x)) || '';
  });
}
const wrongPair = ([a, b]) => (!a || !b ? '先選誰對誰' : a === b ? '選兩個不同的' : '');

const short = (n) => ([...n].length > 6 ? `${[...n].slice(0, 5).join('')}…` : n);

// 問號第一行：現在該做什麼
function battleTip(c, x) {
  if (x.s === 'lost') return LOST;
  if (x.s === 'fly' || x.s === 'land') return '看打中了沒';
  if (paused(x)) return '都沒人打，叫大家回來';
  if (x.s !== 'aim') return '準備開砲';
  const m = moverOf(c, x.f);
  if (stuck(c, x)) return stuck(c, x);
  if (myTurn(c, x) || helping(c, x)) return aimAt(x) < 0 ? '點一格，再按「發射」' : '按「發射」';
  return `等${short(nameOf(m))}開砲`;
}
function placeTip(c, x) {
  const wait = [0, 1].filter((s) => !fleetOf(c, s).ok);
  if (wait.some((s) => canPlace(c, s) && mySide(c) === s)) return '船擺好就按「好了」';
  if (wait.some((s) => canPlace(c, s))) return '幫他擺，再按「好了」';
  if (wait.some((s) => canHelp(c, s))) return '按「幫他擺好」';
  if (stuck(c, x)) return stuck(c, x);
  return wait.length > 1 ? '等兩邊擺好' : `等${short(sideName(c, wait[0]))}擺好`;
}

const SETS = [
  ['n', '海面', { 8: '快速 8×8', 10: '經典 10×10' }],
  ['again', '打中了', { 1: '再打一次', 0: '換對方打' }],
  ['len', '每一發限時', { 0: '不限', 15: '15 秒', 30: '30 秒' }],
];

// 剛沉的那艘多長
const lastLen = (c, x) => shipsOf(fleetOf(c, 1 - x.last.s))[shipAt(c, 1 - x.last.s, x.last.c)].l;

const tvSeas = (c, x) =>
  [0, 1]
    .map((s) => {
      const { k, id } = sides(c)[s];
      const t = k === 't' ? team(id) : null;
      const win = x.s === 'over' && x.f.win !== 'd' ? (x.f.win === s ? ' win' : ' lose') : '';
      const on = x.s === 'aim' && x.f.side === s ? ' shoot' : '';
      const down = x.f && x.s !== 'over' && under(x) === s ? ' under' : '';
      const note = c.shot ? `剩 ${shipsLeft(c, s, x)} 艘` : fleetOf(c, s).ok ? '好了' : '擺船中';
      return `<div class="bm-half${on}${down}${win}"><p class="bm-name">${on ? pic('cannon') : ''}<span class="${
        t ? `chip tc${t.o}` : ''
      }">${badge(c, s)}${esc(sideName(c, s))}</span><span class="bm-ships">${note}</span></p>${sea(c, s, x, { tv: true })}</div>`;
    })
    .join('') + (x.s === 'land' && result(c, x) === 'sunk' ? show(c, x) : '');

let shown = {}; // 電視現在畫的是哪一份

APPS.boom = {
  ...about,
  go: ['bmPlace', 'bmGo'], // 按了這些，電視就切到遊戲畫面
  keep: ['cf'], // 主持人的設定，重開一局也留著
  art: '<path class="a2" d="M14 58h52l-8 16H24z"/><path class="a2" d="M26 58V44h20v14M34 44V32h10"/><circle class="fa drop" cx="96" cy="60" r="6"/><path class="dot" d="M50 34Q74 8 96 48"/><path class="ac bob" d="M6 82q8-6 16 0t16 0 16 0 16 0 16 0 16 0 12-2"/><path class="aa blink" d="M84 58l-7-4M108 58l7-4M96 46v-8"/>',
  idle() {
    return ['none', 'over'].includes(look().s);
  },
  next() {
    const c = st();
    const x = look();
    if (this.idle()) return { act: 'bmPlace', label: x.s === 'over' ? '再一局' : '擺船', tip: wrongPair(pair()) };
    if (x.s !== 'place')
      return {
        act: 'bmGo',
        label: x.s === 'lost' || paused(x) ? '暫停中' : '對戰中',
        disabled: true,
        tip: battleTip(c, x),
      };
    return ready(c)
      ? { act: 'bmGo', label: '開始' }
      : { act: 'bmGo', label: '等兩邊擺好', disabled: true, tip: placeTip(c, x) };
  },
  result() {
    const c = st();
    const x = look();
    if (x.s !== 'over') return null;
    const { win } = x.f;
    const give = (list, more) => {
      const id = list.map((s) => sides(c)[s].id);
      return isTeam(c) ? { key: `${c.t}`, p: [], t: id, ...more } : { key: `${c.t}`, p: id, ...more };
    };
    if (win === 'd') return give([0, 1], { word: '平手', tip: '平手，要加分按 +50' });
    const best = shotsOf(c).filter((k) => k.i && k.s === win && k.p && shipAt(c, 1 - win, k.c) !== null);
    return isTeam(c) ? give([win], { p: best.slice(-1).map((k) => k.p) }) : give([win]); // 給個人：最後打中的人
  },
  setupStays: true, // 每一局都要選誰對誰
  setup() {
    const v = pair();
    const cf = cfg();
    const pick = (k, label, now) =>
      `<select data-draft="${k}" aria-label="${label}"><option value="">${label}</option>${(teamPlay()
        ? teams()
        : players()
      )
        .map((p) => `<option value="${esc(p.id)}"${now === p.id ? ' selected' : ''}>${esc(p.n)}</option>`)
        .join('')}</select>`;
    return `<p class="sub">誰對誰</p><div class="grid2">${pick('bma', '先打', v[0])}${pick('bmb', '後打', v[1])}</div>${SETS.map(
      ([key, title, list]) =>
        `<p class="sub">${title}</p><div class="seg">${Object.entries(list)
          .map(
            ([d, t]) =>
              `<button class="btn sm" data-act="bmSet" data-id="${key}" data-d="${d}" aria-pressed="${
                String(cf[key]) === d
              }">${t}</button>`,
          )
          .join('')}</div>`,
    ).join('')}`;
  },
  more() {
    const c = st();
    const { s } = look();
    if (s === 'none' || s === 'over') return '';
    const redo = [0, 1]
      .filter((i) => s === 'place' && fleetOf(c, i).ok)
      .map((i) => askBtn('bmClear', `${esc(sideName(c, i))} 重擺`, '確定重擺', String(i)))
      .join('');
    return `<div class="acts">${redo}${s === 'place' || s === 'lost' ? '' : askBtn('bmEnd', '提早結束', '確定結束')}${askBtn(
      'bmStop',
      '這局不算',
      '確定不算',
    )}</div>`;
  },
  host() {
    const c = st();
    const x = look();
    return x.s === 'none' ? '' : view(c, x) + APPS.boom.more();
  },
  phone() {
    const c = st();
    const x = look();
    if (x.s !== 'none') return view(c, x);
    return `<p class="soft" style="margin-top:var(--space-md)">${esc(
      whyNot() || (role() === 'host' ? '選誰對誰，再按「擺船」' : '等主持人開局。'),
    )}</p>`;
  },
  tv() {
    shown = {};
    return '<div class="fc-page fc-bm"><div class="bm-head"></div><div class="bm-two"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.fc-bm');
    if (!page) return;
    const c = st();
    const x = look();
    const v = left(c, x);
    if (shown.room === S.room && shown.k === x.k && shown.v === v) return;
    const same = shown.room === S.room && shown.k === x.k; // 只有秒數變了
    shown = { room: S.room, k: x.k, v, html: shown.html };
    page.querySelector('.bm-head').innerHTML = !c.sides
      ? '<p class="bm-say">等主持人開始</p>'
      : c.shot
        ? say(c, x, true) + timer(c, x)
        : `<p class="bm-say">${ready(c) ? '準備開戰' : '擺船中'}</p>`;
    if (same) return;
    page.className = `fc-page fc-bm bm-${x.s}`;
    page.setAttribute('style', since());
    const html = c.sides ? (x.s === 'lost' ? LOST_SEA : tvSeas(c, x)) + preload(c) : '';
    if (html === shown.html) return;
    shown.html = html;
    const two = page.querySelector('.bm-two');
    two.setAttribute('style', beat());
    two.innerHTML = html;
  },
  onRoom() {
    look(); // 記下看到最新一發的時間、這一局當過哪一邊
  },
};

// ---- 寫入 ----

// 被擋會跳「沒有權限」。done 是「其實不用理」：兩支手機同時按、剛好超時，規則只收一次，另一個當作沒按到。
// 別人按成立的那一筆可能晚一點才到，等 0.4 秒再決定要不要說
const NO = '沒有權限';
const always = () => true;
async function put(o, done) {
  const ok = await write(Object.fromEntries(Object.entries(o).map(([k, v]) => [`play/boom/${k}`, v])));
  if (ok || !done || $('toast').textContent !== NO) return ok;
  toast('');
  if (!done()) await new Promise((r) => setTimeout(r, 400));
  if (!done()) toast(NO);
  return false;
}

// 整份寫這一邊的船。主持人幫沒手機的人擺就不寫是誰
const save = (c, s, f, ok, done = ok && (() => fleetOf(st(), s).ok)) =>
  put(
    {
      [`fleet/${s}`]: { ...f, ...(placer(c, s) === myPid() && myPid() ? { p: myPid() } : {}), ...(ok && { ok: true }) },
    },
    done,
  );

// 還沒有船就自動擺一組；已經有了（重新整理、換手機）就不動
let autoAt = 0;
function autoPlace(c) {
  if (!c.sides || c.shot || !S.online || info().open === false || Date.now() < autoAt) return;
  const s = [0, 1].find((i) => !fleetOf(c, i).b && canPlace(c, i));
  if (s === undefined) return;
  autoAt = Date.now() + 2000; // 沒寫成功，過一下再試
  save(c, s, shuffled(c.n), false, () => fleetOf(st(), s).b).then(() => {
    if (fleetOf(st(), s).b) autoAt = 0;
  });
}

// ---- 每 0.1 秒：到時間就換畫面、出聲 ----

let heard = null;
function listen(c, x) {
  const v = left(c, x);
  const was = heard;
  heard = { k: x.k, v };
  if (!was || (role() === 'tv' && !$focus.querySelector('.fc-bm'))) return;
  if (was.k === x.k) {
    if (v !== was.v && hurry(v) && !paused(x)) Sfx.play('tap', 0.5);
  } else if (x.s === 'fly') Sfx.play('whoosh', 0.4);
  else if (x.s === 'land') {
    const r = result(c, x);
    if (r === 'sunk')
      Sfx.play('beng'); // 「蹦！」只有這一聲
    else Sfx.play(r === 'hit' ? 'ok' : 'tap', 0.5);
  } else if (x.s === 'late' && !paused(x)) Sfx.play('ding', 0.6);
  else if (x.s === 'over') Sfx.play(x.f.win === 'd' ? 'sparkle' : 'fanfare');
}

let drawn = '';
whilePlaying('boom', 100, () => {
  const c = st();
  const x = look();
  autoPlace(c);
  listen(c, x);
  const v = left(c, x);
  document.querySelectorAll('#app .bm-left').forEach((el) => {
    if (!v || el.textContent === v) return;
    el.textContent = v;
    el.classList.toggle('hurry', !!hurry(v));
  });
  const now = x.k + stuck(c, x);
  if (now === drawn) return;
  drawn = now;
  if (S.tab === 'game') refresh();
});

// ---- 按鈕 ----

Object.assign(APP_ACT, {
  bmSet: (d) => APPS.boom.idle() && put({ [`cf/${d.id}`]: Number(d.d) }),
  bmPlace: async () => {
    if (!APPS.boom.idle()) return false;
    const two = pair();
    if (wrongPair(two)) {
      toast(wrongPair(two));
      return false;
    }
    const cf = cfg();
    const k = teamPlay() ? 't' : 'p';
    return write({
      'play/boom': {
        cf,
        t: Math.round(sNow()),
        sides: { 0: { k, id: two[0] }, 1: { k, id: two[1] } },
        n: cf.n,
        how: capOnly() ? 'cap' : 'turn', // 開始那一刻定下來，中途不變
        again: !!cf.again,
        gap: GAP,
        ...(cf.len ? { len: cf.len * 1000 } : {}),
      },
    });
  },
  bmGo: () => {
    const c = st();
    return (
      look().s === 'place' &&
      ready(c) &&
      put({ 'shot/0': { i: 0, s: 1, c: -1, w: 0, h0: 0, h1: 0, at: serverTimestamp() }, crew: crewOf(c) }, always)
    );
  },
  bmMix: (d) => {
    const c = st();
    return canPlace(c, d.id) && save(c, d.id, shuffled(c.n));
  },
  bmTurn: (d) => {
    const c = st();
    if (Date.now() - dragged < 100 || !canPlace(c, d.id)) return false; // 剛拖完放手也會算點一下
    const f = turned(c.n, shipsOf(fleetOf(c, d.id)), Number(d.d));
    if (!f) {
      toast('這裡轉不過去');
      return false;
    }
    spun = { id: `${d.id}:${d.d}`, at: Date.now() };
    return save(c, d.id, f);
  },
  bmOk: (d) => {
    const c = st();
    const f = canPlace(c, d.id) && build(c.n, shipsOf(fleetOf(c, d.id)));
    return !!f && save(c, d.id, f, true);
  },
  // 不能看位置的人幫忙擺：擺好就鎖
  bmHelp: (d) => {
    const c = st();
    return canHelp(c, d.id) && save(c, d.id, shuffled(c.n), true);
  },
  bmAim: (d) => {
    const x = look();
    if (canFire(st(), x)) aim = { k: x.turn, c: Number(d.d) };
  },
  bmFlip: () => {
    const { s, turn } = look();
    // 發射鈕剛變成小張的海：連按的第二下不算
    if (s === 'fly' || s === 'land' || Date.now() - stage.at < TWICE) return;
    flip = flip === turn ? '' : turn;
  },
  bmNote: (d) => {
    const c = st();
    const s = mySide(c);
    if (!canNote(c, look())) return false;
    const cell = Number(d.d);
    const now = ((c.note || [])[s] || {})[myPid()];
    return put({ [`note/${s}/${myPid()}`]: now === cell ? null : cell });
  },
  bmFire: async () => {
    const c = st();
    const x = look(); // 按下這一刻重新算輪到誰
    const { side, i, w, hits } = x.f || {};
    const cell = aimAt(x);
    if (!canFire(c, x) || cell < 0 || firing || seaOf(c, 1 - side).got[cell]) return;
    const h = hits.slice();
    if (shipAt(c, 1 - side, cell) !== null) h[side] += 1;
    const p = moverOf(c, x.f);
    firing = x.turn;
    refresh(); // 先鎖住按鈕
    await put(
      {
        [`shot/${i}`]: { i, s: side, ...(p && { p }), c: cell, w, h0: h[0], h1: h[1], at: serverTimestamp() },
        [`dot/${side}_${cell}`]: i,
      },
      always,
    );
    firing = '';
  },
});

sure.bmClear = (d) => look().s === 'place' && put({ [`fleet/${d.id}`]: null });
sure.bmEnd = () => !!st().shot && !APPS.boom.idle() && put({ end: serverTimestamp() });
sure.bmStop = async () => {
  const [a, b] = sides(st());
  const ok = await write(
    Object.fromEntries(
      Object.keys(st())
        .filter((k) => k !== 'cf')
        .map((k) => [`play/boom/${k}`, null]),
    ),
    '已取消',
  );
  if (ok && a) Object.assign(S.drafts, { bma: a.id, bmb: b.id }); // 不算的那一局，先後不對調
  return ok;
};

// ---- 拖船：先在手機上動，放手而且擺得下才寫 ----

let drag = null;
let dragged = 0;
const dropAt = ({ el, x0, y0, u, c, s, k }, e) => {
  const b = shipsOf(fleetOf(c, s))[k];
  const x = (b.c % c.n) + Math.round((e.clientX - x0) / u);
  const y = Math.floor(b.c / c.n) + Math.round((e.clientY - y0) / u);
  const f = moved(c.n, shipsOf(fleetOf(c, s)), k, x, y);
  el.classList.toggle('bad', !f);
  return f && { f, x, y };
};
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.bm-put .bm-ship');
  const c = st();
  if (!el || drag || !e.isPrimary || !canPlace(c, el.dataset.id)) return;
  const u = el.parentNode.clientWidth / c.n;
  drag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, u, c, s: Number(el.dataset.id), k: Number(el.dataset.d) };
  el.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  const dy = e.clientY - drag.y0;
  if (!drag.on && Math.hypot(dx, dy) < 8) return; // 手指抖一下還是算點
  drag.on = true;
  drag.el.classList.add('drag');
  drag.el.style.transform = `translate(${dx}px,${dy}px)`;
  dropAt(drag, e);
});
const drop = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  dragged = Date.now();
  const to = e.type === 'pointerup' && dropAt(d, e);
  d.el.classList.remove('drag', 'bad');
  d.el.style.transform = '';
  if (!to || !canPlace(st(), d.s)) return; // 擺不下：彈回原位
  d.el.style.setProperty('--x', to.x);
  d.el.style.setProperty('--y', to.y);
  save(d.c, d.s, to.f).then(refresh);
};
document.addEventListener('pointerup', drop);
document.addEventListener('pointercancel', drop);
