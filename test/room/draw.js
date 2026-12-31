// 隨機分隊的投影動畫。
import { $focus } from './page.js';
import { esc, fit } from '../shared/util.js';
import { calm, face, longest, shape, teamsFit } from './look.js';
import { Sfx, soundOn } from './sound.js';
import { S } from './state.js';
import { fc, nameOf, sNow, team, teams } from './data.js';
import { later, sized } from './focus.js';

const SPIN = 1800;
const STEP = 1500;
// 每個人配他抽到的隊，還有各段的時間（從開始那一刻算，毫秒）
function plan() {
  const d = (S.room.show || {}).draw || {};
  const to = (d.to || '').split(',');
  const picks = (d.order || '')
    .split(',')
    .map((id, i) => ({ id, to: to[i] })) // 先配對再拿掉被刪的人，後面的人才不會跑錯隊
    .filter((x) => nameOf(x.id));
  const LIST = 700 + picks.length * 70;
  const T0 = LIST + SPIN;
  return { picks, start: d.t || sNow(), LIST, T0, END: T0 + picks.length * STEP + 200 };
}
export const drawDone = () => {
  const p = plan();
  return sNow() - p.start >= p.END;
};

// 聲音不靠投影：沒電視時主持人手機也要出聲。演到一半才進來的，前面的不補播
let playing = '';
let timers = [];
export function drawSound() {
  const f = fc();
  const k = f && f.p === 'draw' ? String(f.t) : '';
  if (playing && !soundOn()) Sfx.stop('march'); // 演到一半關掉聲音、離開觀賽
  if (k === playing) return;
  playing = k;
  timers.forEach(clearTimeout);
  timers = [];
  Sfx.stop('march');
  if (!k) return;
  const { picks, start, LIST, T0, END } = plan();
  const at = (ms, fn) => {
    const wait = ms - (sNow() - start);
    if (wait >= -300) timers.push(setTimeout(fn, Math.max(0, wait)));
  };
  // 配樂是循環的，晚收到也照播
  const gone = sNow() - start;
  if (gone < END) timers.push(setTimeout(() => Sfx.loop('march'), Math.max(0, -gone)));
  for (let ms = 0; ms < SPIN; ms += 240) at(LIST + ms, () => Sfx.play('tap', 0.4));
  picks.forEach((_, i) => {
    const base = T0 + i * STEP;
    [0, 150, 320, 520].forEach((o) => at(base + o, () => Sfx.play('tap', 0.5)));
    at(base + 650, () => Sfx.play('ding'));
    if (!calm.matches) at(base + 1150, () => Sfx.play('whoosh', 0.6));
  });
  at(END, () => {
    Sfx.stop('march');
    Sfx.play('fanfare');
  });
}

// 隨機分隊：先列出全員，抽籤燈亂跑一陣，再一個一個點名、飛進自己那隊（各台照開始時間同步）
export function drawFocus() {
  const { picks, start, LIST, T0, END } = plan();
  const ts = teams();
  const inner = (id) => `${face(id)}<b>${esc(nameOf(id))}</b>`;
  const list = (tid) => $focus.querySelector(`.dr-side ol[data-t="${CSS.escape(tid)}"]`);
  const names = picks.map(({ id }) => nameOf(id));
  const tn = (id) => (team(id) || { n: '' }).n;
  // 點名那一行：橫放「名字＋隊名」排一行，直放各一行
  const now = `--a:${longest(names.concat(ts.map((t) => t.n))) + 1.5};--b:${Math.max(
    8,
    ...picks.map((x) => +fit(nameOf(x.id)) + +fit(tn(x.to)) + 2),
  )}`;
  const chips = picks
    .map(({ id }, i) => `<span class="dr-chip" style="--i:${i}" data-p="${esc(id)}">${inner(id)}</span>`)
    .join('');
  const cols = ts
    .map(
      (t) =>
        `<div class="dr-side tc${t.o}"><h3>${shape(t.o)}<span class="cut">${esc(t.n)}</span></h3><ol data-t="${esc(t.id)}"></ol></div>`,
    )
    .join('');
  return {
    html: `<div class="fc-page dr" style="${now}"><p class="fc-title">隨機分隊</p><p class="dr-now"></p><div class="dr-pool">${
      chips
    }</div><div class="dr-cols" style="--n:${ts.length};${teamsFit()}">${cols}</div></div>`,
    // 先假裝全員都進隊，量出放得下的大小，演到最後才不會滿出去
    update() {
      const page = $focus.querySelector('.dr');
      const k = sized();
      if (page.dataset.k === k) return;
      page.dataset.k = k;
      const tmp = picks.flatMap(({ id, to }) => {
        const ol = list(to);
        if (!ol || ol.querySelector(`[data-in="${CSS.escape(id)}"]`)) return [];
        const li = document.createElement('li');
        li.className = 'dr-chip';
        li.innerHTML = inner(id);
        ol.appendChild(li);
        return [li];
      });
      for (let s = 1; s > 0.45; s -= 0.05) {
        page.style.setProperty('--s', s);
        if (page.scrollHeight <= page.clientHeight) break;
      }
      tmp.forEach((li) => li.remove());
    },
    // 切到投影時開始演（聲音在 drawSound）
    sound() {
      const q = (sel) => $focus.querySelector(sel);
      const el = (id) => q(`.dr-pool .dr-chip[data-p="${CSS.escape(id)}"]`);
      const say = (h) => {
        const p = q('.dr-now');
        if (p) p.innerHTML = h;
      };
      const at = (ms, fn) => {
        const wait = ms - (sNow() - start);
        later(Math.max(0, wait), () => fn(wait < -300));
      }; // 晚進來的直接跳到結果
      const left = () => [...$focus.querySelectorAll('.dr-pool .dr-chip:not(.gone)')];
      const lit = (c) => {
        $focus.querySelectorAll('.dr-chip.lit').forEach((x) => x.classList.remove('lit'));
        if (c) c.classList.add('lit');
      };
      const any = () => {
        const l = left();
        return l[Math.floor(Math.random() * l.length)];
      };
      const pool = q('.dr-pool');
      if (pool && sNow() - start < LIST) pool.classList.add('enter');
      at(0, (late) => {
        if (!late) say('<span>全員到齊</span>');
      });
      at(LIST, (late) => {
        if (pool) pool.classList.remove('enter');
        if (!late) say('<span>抽籤中…</span>');
      }); // 出場動畫收掉，點名放大與變淡才看得到
      for (let k = 0; k < SPIN / 120; k++)
        at(LIST + k * 120, (late) => {
          if (!late) lit(any());
        });
      picks.forEach(({ id, to }, i) => {
        const base = T0 + i * STEP;
        [0, 150, 320, 520].forEach((o, j) =>
          at(base + o, (late) => {
            if (!late) lit(j === 3 ? el(id) : any());
          }),
        );
        at(base + 650, (late) => {
          if (late) return;
          const t = team(to);
          const c = el(id);
          if (c) c.classList.add('pick');
          say(
            `<span>${esc(nameOf(id))}</span>${t ? `<span class="dr-to tc${t.o}">${shape(t.o)}${esc(t.n)}</span>` : ''}`,
          );
        });
        at(base + 1150, (late) => fly(id, to, late));
      });
      at(END, () => {
        lit(null);
        q('.dr').classList.add('done');
        say('<span>分好了！</span>');
      });
      function fly(id, tid, late) {
        const c = el(id);
        const ol = list(tid);
        if (!c || !ol) return;
        const li = document.createElement('li');
        li.className = 'dr-chip';
        li.dataset.in = id;
        li.innerHTML = c.innerHTML;
        const a = c.getBoundingClientRect();
        c.classList.remove('lit', 'pick');
        c.classList.add('gone');
        ol.appendChild(li);
        if (late || calm.matches) return;
        const b = li.getBoundingClientRect();
        li.style.zIndex = 5;
        li.style.transform = `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${(a.width / b.width).toFixed(
          3,
        )})`;
        li.getBoundingClientRect();
        li.style.transition = 'transform 520ms cubic-bezier(.3,1.3,.5,1)';
        li.style.transform = '';
        setTimeout(() => {
          li.style.zIndex = '';
          li.style.transition = '';
        }, 650);
      }
    },
  };
}
