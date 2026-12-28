// 題庫與牌堆：內建題目＋這支手機自己加的，存在這支手機。
import { shuffle, store } from '../shared/util.js';
import { WORDS } from '../shared/words.js';

export const own = () => [
  ...new Set(
    (store.get('ch-own') || '')
      .split(/[\s,，、]+/)
      .map((w) => w.slice(0, 20))
      .filter(Boolean),
  ),
];

const onlyOwn = () => store.get('ch-only') === '1' && own().length > 0;
export const pool = () => (onlyOwn() ? own() : [...new Set(WORDS.concat(own()))]);

const used = () => {
  try {
    return new Set(JSON.parse(store.get('ch-used') || '[]'));
  } catch (e) {
    return new Set();
  }
};

export const fresh = () => {
  const u = used();
  return pool().filter((w) => !u.has(w));
};

// 牌堆存在這台手機：出過的題目記著，全部出完才重來
let deck = [];

export function peek() {
  if (!deck.length) {
    let d = fresh();
    if (!d.length) {
      store.set('ch-used', '[]');
      d = pool();
    }
    deck = shuffle(d);
  }
  return deck[0];
}

export function took(w) {
  if (deck[0] === w) deck.shift();
  const u = [...used(), w];
  store.set('ch-used', JSON.stringify(u.slice(-3000)));
}

// 退回上一題時，把剛才那題放回最上面
export function putBack(w) {
  deck.unshift(w);
}

// 題庫改過，重新洗牌
export function reshuffle() {
  deck = [];
}

export function forgetUsed() {
  store.set('ch-used', '[]');
  deck = [];
}
