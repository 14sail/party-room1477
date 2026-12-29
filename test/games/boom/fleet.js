// 轟隆隆的算式：擺船、打中哪艘、輪到誰。只算，不碰畫面和資料庫。
// 格子是一個數字：第幾排 × n + 第幾行，從 0 開始。船是 { c 船頭格, d 0 橫 1 直, l 長度 }
export const LENS = { 8: [4, 3, 3, 2], 10: [5, 4, 3, 3, 2] }; // 跟資料庫規則一樣，要改兩邊一起改
const TOTAL = Object.fromEntries(Object.entries(LENS).map(([n, l]) => [n, l.reduce((a, b) => a + b)])); // 打中幾格就贏

export const cellsOf = (n, { c, d, l }) => Array.from({ length: l }, (_, i) => c + i * (d ? n : 1));

// 這些船排不排得下。可以就回要存的 { b, m }，超出或重疊回 null
export function build(n, ships) {
  const b = {};
  const m = {};
  for (const [k, { c, d, l }] of ships.entries()) {
    if (c < 0 || c >= n * n || (d ? Math.floor(c / n) : c % n) + l > n) return null;
    for (const p of cellsOf(n, { c, d, l })) {
      if (p in m) return null;
      m[p] = k;
    }
    b[k] = { c, d, l };
  }
  return { b, m };
}

export const shipsOf = (fleet) => Object.values((fleet || {}).b || {});

export function shuffled(n) {
  for (;;) {
    const f = build(
      n,
      LENS[n].map((l) => ({ c: Math.floor(Math.random() * n * n), d: Math.random() < 0.5 ? 1 : 0, l })),
    );
    if (f) return f;
  }
}

// 第 k 艘換位置（船頭在第 y 排第 x 行）；擺不下回 null
export function moved(n, ships, k, x, y, d = ships[k].d) {
  if (x < 0 || y < 0 || x >= n || y >= n) return null;
  return build(
    n,
    ships.map((s, i) => (i === k ? { ...s, c: y * n + x, d } : s)),
  );
}

// 第 k 艘轉方向：繞著船頭轉，不行就換繞下一格
export function turned(n, ships, k) {
  const { c, d, l } = ships[k];
  const x = c % n;
  const y = Math.floor(c / n);
  for (let i = 0; i < l; i++) {
    const f = d ? moved(n, ships, k, x - i, y + i, 0) : moved(n, ships, k, x + i, y - i, 1);
    if (f) return f;
  }
  return null;
}

export const fleetOf = (c, side) => (c.fleet || [])[side] || {};
// 第幾艘；沒有船是 null。資料庫會把 0、1、2… 的鍵變成陣列，空格是 undefined 或 null
export const shipAt = (c, side, cell) => (fleetOf(c, side).m || {})[cell] ?? null;

// 每一發，照順序；第 0 發是「開始」
export const shotsOf = (c) =>
  Object.values(c.shot || {})
    .filter(Boolean)
    .sort((a, b) => a.i - b.i);

// 現在輪到哪一邊、打中幾格、誰贏了。換人不寫進資料庫，每台自己算
export function fold(c, now) {
  const [first, ...list] = shotsOf(c);
  const turns = [0, 0]; // 兩邊各換過幾次手（超時也算），決定輪到第幾個隊員
  let side = 1 - first.s;
  let last = first;
  const skip = (w) => {
    turns[side] += Math.ceil(w / 2);
    turns[1 - side] += Math.floor(w / 2);
    if (w % 2) side = 1 - side;
  };
  for (const x of list) {
    skip(x.w);
    if (!(c.again && shipAt(c, 1 - side, x.c) !== null)) {
      turns[side] += 1;
      side = 1 - side;
    }
    last = x;
  }
  const hits = [last.h0, last.h1];
  const over = !!c.end || hits.includes(TOTAL[c.n]);
  const per = c.len ? c.gap + c.len : 0; // 一段 = 動畫 gap + 可以打 len
  const w = per && !over ? Math.max(0, Math.floor((now - last.at) / per)) : 0;
  skip(w);
  const from = last.at + w * per + (c.gap || 0); // 這時才開放發射
  const win = !over ? null : hits[0] === hits[1] ? 'd' : hits[0] > hits[1] ? 0 : 1;
  return { side, turns, w, hits, over, win, last, i: last.i + 1, from, to: c.len ? from + c.len : 0 };
}

// side 這片海現在的樣子：{ got: { 格子: 'hit' 或 'miss' }, sunk: [沉掉的第幾艘] }。upto 之後的還在飛，不算
export function seaOf(c, side, upto = Infinity) {
  const got = {};
  shotsOf(c).forEach((x) => {
    if (x.i > 0 && x.i <= upto && x.s === 1 - side) got[x.c] = shipAt(c, side, x.c) === null ? 'miss' : 'hit';
  });
  const sunk = shipsOf(fleetOf(c, side))
    .map((b, k) => (cellsOf(c.n, b).every((p) => got[p]) ? k : -1))
    .filter((k) => k >= 0);
  return { got, sunk };
}
