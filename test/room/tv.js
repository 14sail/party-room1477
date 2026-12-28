// 電視：點一下開始觀賽、離開觀賽、不關螢幕。
import { keepAwake, store } from '../shared/util.js';
import { icon } from '../shared/icons.js';
import { Sfx } from './sound.js';
import { S } from './state.js';
import { role } from './data.js';
import { render } from './render.js';
import { renderFocus } from './focus.js';

// 第一次要點一下：瀏覽器規定要點過才准出聲、才准全螢幕
export function tvGate() {
  if (document.querySelector('.tv-gate')) return;
  const g = document.createElement('div');
  g.className = 'tv-gate';
  g.innerHTML = `${icon(
    'tv',
    96,
  )}<p>點一下開始觀賽</p><p class="soft" style="font-size:var(--text-lg);font-family:var(--font-body);font-weight:700">之後畫面會自己跟著主持人換</p>`;
  g.addEventListener('click', async () => {
    g.remove();
    await Sfx.unlock();
    try {
      await document.documentElement.requestFullscreen();
    } catch (e) {}
    keepAwake();
  });
  document.body.appendChild(g);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && role() === 'tv') keepAwake();
});

// 點兩下（或按 Esc）才出現「離開觀賽」，平常畫面上沒有任何按鈕
let leaveTimer;

function showLeave() {
  if (role() !== 'tv') return;
  let b = document.querySelector('.tv-leave');
  if (!b) {
    b = document.createElement('button');
    b.className = 'btn tv-leave';
    b.textContent = '離開觀賽';
    b.addEventListener('click', () => {
      store.set(`room-tv-${S.code}`, null);
      b.remove();
      try {
        document.exitFullscreen();
      } catch (e) {}
      render();
      renderFocus();
    });
    document.body.appendChild(b);
  }
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => b.remove(), 4000);
}

document.addEventListener('dblclick', showLeave);

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') showLeave();
});
