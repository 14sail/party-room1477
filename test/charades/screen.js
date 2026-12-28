// 「畫面」那台（電視、平板）的聲音、全螢幕與不關螢幕。音效只從畫面出，按鈕手機安靜。
import { createSound } from '../shared/sound.js';
import { keepAwake } from '../shared/util.js';
import { S } from './state.js';

export const Sfx = createSound({ names: ['tap', 'whoosh', 'ok', 'jump', 'bell', 'fanfare'] });

// 要在點一下的當下呼叫，瀏覽器才准出聲、准全螢幕
export async function goBig() {
  await Sfx.unlock();
  try {
    await document.documentElement.requestFullscreen();
  } catch (e) {}
  keepAwake();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.mode === 'tv') keepAwake();
});
