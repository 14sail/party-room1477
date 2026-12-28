// 房間的聲音。只有電視出聲；沒有電視的房間由主持人手機出聲（可關）。玩家手機一律安靜。
import { createSound } from '../shared/sound.js';
import { info, role } from './data.js';
import { S } from './state.js';

export const soundOn = () => role() === 'tv' || (role() === 'host' && !info().tv && S.hostSound);

export const Sfx = createSound({
  names: [
    'opening',
    'ding',
    'fail',
    'tap',
    'roll',
    'boom',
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
  hello: () => (role() === 'tv' ? '開始觀賽' : '聲音開了'),
});
