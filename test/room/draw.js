// 隨機分隊的投影動畫。
import { $focus } from './page.js';
import { esc } from '../shared/util.js';
import { calm, face, shape } from './look.js';
import { Sfx } from './sound.js';
import { S } from './state.js';
import { nameOf, sNow, team, teams } from './data.js';
import { later } from './focus.js';

// 隨機分隊：先列出全員，抽籤燈亂跑一陣，再一個一個點名、飛進自己那隊（各台照開始時間同步）
export function drawFocus() {
  const d = (S.room.show || {}).draw || {};
  const order = (d.order || '').split(',').filter(nameOf);
  const to = (d.to || '').split(',');
  const ts = teams();
  const start = d.t || sNow();
  const LIST = 700 + order.length * 70;
  const SPIN = 1800;
  const STEP = 1500;
  const T0 = LIST + SPIN;
  const chips = order
    .map(
      (id, i) =>
        `<span class="dr-chip" style="--i:${i}" data-p="${esc(id)}">${face(id)}<b>${esc(nameOf(id))}</b></span>`,
    )
    .join('');
  const cols = ts
    .map((t) => `<div class="dr-side tc${t.o}"><h3>${shape(t.o)}${esc(t.n)}</h3><ol data-t="${esc(t.id)}"></ol></div>`)
    .join('');
  return {
    html: `<div class="fc-page dr"><p class="fc-title">隨機分隊</p><p class="dr-now"></p><div class="dr-pool">${
      chips
    }</div><div class="dr-cols" style="--n:${ts.length}">${cols}</div></div>`,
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
        if (!late) {
          say('<span>全員到齊</span>');
          Sfx.play('march');
        }
      });
      at(LIST, (late) => {
        if (pool) pool.classList.remove('enter');
        if (!late) say('<span>抽籤中…</span>');
      }); // 出場動畫收掉，點名放大與變淡才看得到
      for (let k = 0; k < SPIN / 120; k++)
        at(LIST + k * 120, (late) => {
          if (late) return;
          lit(any());
          if (k % 2 === 0) Sfx.play('tap', 0.4);
        });
      order.forEach((id, i) => {
        const base = T0 + i * STEP;
        [0, 150, 320, 520].forEach((o, j) =>
          at(base + o, (late) => {
            if (late) return;
            lit(j === 3 ? el(id) : any());
            Sfx.play('tap', 0.5);
          }),
        );
        at(base + 650, (late) => {
          if (late) return;
          const t = team(to[i]);
          const c = el(id);
          if (c) c.classList.add('pick');
          say(
            `<span>${esc(nameOf(id))}</span>${t ? `<span class="dr-to tc${t.o}">${shape(t.o)}${esc(t.n)}</span>` : ''}`,
          );
          Sfx.play('ding');
        });
        at(base + 1150, (late) => fly(id, to[i], late));
      });
      at(T0 + order.length * STEP + 200, (late) => {
        lit(null);
        say('<span>分好了！</span>');
        if (!late) Sfx.play('fanfare');
      });
      function fly(id, tid, late) {
        const c = el(id);
        const ol = q(`.dr-side ol[data-t="${CSS.escape(tid)}"]`);
        if (!c || !ol) return;
        const li = document.createElement('li');
        li.className = 'dr-chip';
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
        Sfx.play('whoosh', 0.6);
        setTimeout(() => {
          li.style.zIndex = '';
          li.style.transition = '';
        }, 650);
      }
    },
  };
}
