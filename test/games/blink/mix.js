// 千萬別眨眼的換碗算法。只有算式，不碰畫面與資料庫：同一個 seed＋第幾關，每台算出一模一樣的換法。
// 位置（slot）照排由左到右、由上到下從 0 編；碗的編號就是它一開始的位置。

const ROW = 6; // 一排最多幾個：375 寬的手機每個還有 44px 以上
export const BOWLS = [3, 18];

const rowsOf = (c) => {
  const n = Math.ceil(c / ROW);
  return Array.from({ length: n }, (_, i) => Math.floor(c / n) + (i < c % n ? 1 : 0));
};

// 每個位置的座標，單位是一格；短的排置中
export function layout(c) {
  const rows = rowsOf(c);
  const w = Math.max(...rows);
  return {
    w,
    h: rows.length,
    spots: rows.flatMap((len, y) => Array.from({ length: len }, (_, i) => [(w - len) / 2 + i, y])),
  };
}

// 難度：每一項是 [第一關, 最後一關]。c 碗數、ms 換一次幾毫秒、n 換幾次；沒勾「越來越…」就一直用第一關的
export const HARD = {
  easy: { c: [3, 7], ms: [700, 420], n: [7, 14] },
  hard: { c: [5, 12], ms: [420, 200], n: [12, 30] },
  mad: { c: [8, 18], ms: [240, 100], n: [20, 60] },
};
// 自訂一關時可以選的速度與次數；次數只給換起來大約 4 到 15 秒的
export const SPEED = [700, 420, 240, 150, 100];
const TIMES = [6, 10, 15, 20, 30, 40, 60, 100];
export const timesFor = (ms) => TIMES.filter((n) => n * ms >= 3600 && n * ms <= 15000);

const near = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 每一關的 { c, ms, n, f }；f 是進度 0–1，越後面花招越常出現
export function levels(cf) {
  const d = HARD[cf.d] || HARD.easy;
  return Array.from({ length: cf.n }, (_, i) => {
    const f = cf.n > 1 ? i / (cf.n - 1) : 1;
    const go = (on, [a, b]) => a + (b - a) * (on ? f : 0);
    const ms = Math.round(d.ms[0] * (d.ms[1] / d.ms[0]) ** (cf.fast ? f : 0));
    const lv = {
      c: Math.round(go(cf.more, d.c)),
      ms,
      n: clamp(Math.round(go(cf.many, d.n)), Math.ceil(4000 / ms), Math.floor(14000 / ms)),
      f,
    };
    return cf.cus ? { ...lv, ...custom(cf, i, lv) } : lv;
  });
}

// 自訂的這一關：沒改過的就從難度算出來的開始；次數配不上速度就換成最近的
function custom(cf, i, lv) {
  const x = (cf.lv || {})[i] || lv;
  const ms = near(SPEED, x.ms);
  return { c: clamp(x.c, ...BOWLS), ms, n: near(timesFor(ms), x.n) };
}

function dice(seed, lv) {
  let a = (seed ^ Math.imul(lv, 0x9e3779b1)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ARC = 0.45; // 弧線多高（格）

// 一關的換法。steps 的每一步：t 開始、ms 多久、at 這一步之前每個位置是哪個碗、
// mv 誰從哪到哪 [from, to, 弧高]、fake 換到一半縮回去（位置不變）
export function mix(seed, lv, { c, ms, n, f }, tricks) {
  const r = dice(seed, lv);
  const int = (k) => Math.floor(r() * k);
  const gold = int(c); // 黃金在哪個碗，也就是它一開始的位置
  const steps = [];
  let at = Array.from({ length: c }, (_, i) => i);
  let t = 0;
  let last = '';
  const push = (mv, fake, len = ms) => {
    steps.push({ t, ms: len, mv, fake: !!fake, at });
    t += len;
    if (fake) return;
    const next = at.slice();
    mv.forEach(([a, b]) => (next[b] = at[a]));
    at = next;
  };
  const swap = ([a, b]) => [
    [a, b, ARC],
    [b, a, ARC],
  ];
  // 挑兩個位置：不馬上換回剛剛那一對；must 是一定要有黃金的那個碗
  const pair = (must, busy = []) => {
    const free = at.map((_, i) => i).filter((i) => !busy.includes(i));
    for (;;) {
      const a = must ? at.indexOf(gold) : free[int(free.length)];
      const rest = free.filter((i) => i !== a);
      const b = rest[int(rest.length)];
      const k = `${Math.min(a, b)}-${Math.max(a, b)}`;
      if (k !== last || free.length < 3) {
        last = k;
        return [a, b];
      }
    }
  };
  for (let used = 0; used < n;) {
    // 碗很多時黃金要常常動到，才不會盯著一個不動的碗
    const must = !used || r() < 0.5;
    const kind = tricks && used && r() < 0.12 + 0.33 * f ? ['two', 'fake', 'ring'][int(3)] : '';
    if (kind === 'ring') {
      const rows = rowsOf(c);
      const k = int(rows.length);
      const from = rows.slice(0, k).reduce((a, b) => a + b, 0);
      const len = rows[k];
      const dir = int(2) ? 1 : len - 1;
      for (let i = Math.min(n - used, 2 + int(2)); i > 0; i--, used++)
        push(
          Array.from({ length: len }, (_, j) => {
            const to = (j + dir) % len;
            return [from + j, from + to, Math.abs(to - j) > 1 ? ARC * 1.4 : 0];
          }),
        );
      last = '';
      continue;
    }
    const p = pair(must);
    push(kind === 'two' && c > 3 ? swap(p).concat(swap(pair(false, p))) : swap(p), kind === 'fake');
    used++;
  }
  // 看起來停了，突然再換一次
  if (tricks && r() < 0.25 + 0.65 * f) {
    t += 700;
    push(swap(pair(r() < 0.6)), false, Math.min(ms, 260));
  }
  return { c, ...layout(c), gold, end: at.indexOf(gold), steps, len: t };
}

export const stepAt = (p, t) => {
  let i = p.steps.length - 1;
  while (i >= 0 && p.steps[i].t > t) i--;
  return i;
};

// t 毫秒時每個碗在哪：[x, y, 大小, 前後]，照碗的編號排。只看時間，不管之前畫過什麼
export function where(p, t) {
  const s = p.steps[stepAt(p, t)];
  const out = [];
  (s ? s.at : p.spots.map((_, i) => i)).forEach((bowl, slot) => (out[bowl] = [...p.spots[slot], 1, 1]));
  if (!s) return out;
  const k = Math.min(1, (t - s.t) / (s.ms * 0.88)); // 每一步最後停一下，眼睛才跟得上
  const e = s.fake ? 0.42 * Math.sin(Math.PI * k) : k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2;
  s.mv.forEach(([a, b, h]) => {
    const [x, y] = p.spots[a];
    const dx = p.spots[b][0] - x;
    const dy = p.spots[b][1] - y;
    const d = Math.hypot(dx, dy);
    const up = Math.sin(Math.PI * e); // 弧線：一個從前面繞、一個從後面繞
    const side = h ? dx / d || dy / d : 0;
    out[s.at[a]] = [
      x + dx * e - (dy / d) * h * up,
      y + dy * e + (dx / d) * h * up,
      1 + 0.12 * side * up,
      side > 0 ? 3 : side < 0 ? 0 : 1,
    ];
  });
  return out;
}
