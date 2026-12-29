// 房間的聲音。只有電視出聲；沒有電視的房間由主持人手機出聲（可關）。
// 借手機當電視時由那支手機出聲，主持人的手機安靜；其他玩家手機一律安靜。
import { createSound } from '../shared/sound.js';
import { info, role } from './data.js';
import { isScreen, screenUid } from './catalog.js';
import { S } from './state.js';

export const soundOn = () =>
  role() === 'tv' || (screenUid() ? isScreen() && S.screenOn : role() === 'host' && !info().tv && S.hostSound);

export const Sfx = createSound({
  names: [
    'opening',
    'ding',
    'fail',
    'tap',
    'roll',
    'boom',
    'beng',
    'bell',
    'cheer',
    'fanfare',
    'ok',
    'whoosh',
    'jump',
    'clap',
    'sparkle',
    'march',
  ],
  allowed: soundOn,
  hello: () => (role() === 'tv' ? '開始觀賽' : isScreen() ? '準備開始' : '聲音開了'),
});
