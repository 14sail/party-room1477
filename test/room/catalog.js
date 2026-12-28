// 遊戲登記處，與現在這個遊戲的資料。
import { $focus } from './page.js';
import { S } from './state.js';
import { cur, fc, plays } from './data.js';
import { MODES } from '../games/list.js';

export const KIND = { phone: '手機', aid: '附畫面', phys: '實體' };
export const kindOf = (g) => (g.app ? (APPS[g.app] && APPS[g.app].phone ? 'phone' : 'aid') : 'phys');
// 每個遊戲的 game.js 把自己登記進來（APPS.<代號> = {…}）：
//   ...about      名稱、玩法說明、對陣方式（同資料夾的 info.js）
//   host()        主持人面板
//   phone()       玩家手機上的操作；沒有就只看說明
//   tv()          投影的骨架；update() 投影跟著資料更新；sound() 切到投影時放的聲音
//   art           小圖，viewBox 120×90
//   go            按了哪些按鈕算「開始」，電視就切到遊戲畫面
//   keep          重開一局也要留著的欄位（主持人自己設的）
//   onRoom()      房間資料每次更新都要做的事，不管現在玩哪個遊戲
export const APPS = {};

export function itemOf(k) {
  if (!k) return null;
  if (k.startsWith('a:')) {
    const a = APPS[k.slice(2)];
    return a ? { key: k, app: k.slice(2), name: a.name, lines: a.lines, sizes: '', modes: a.modes } : null;
  }
  const g = S.lib[k.slice(2)];
  return g
    ? {
        key: k,
        app: '',
        name: g.name,
        lines: (g.lines || '').split('\n').filter(Boolean),
        sizes: g.sizes || '',
        modes: String(g.modes || 'all')
          .split(',')
          .filter((m) => MODES[m]),
      }
    : null;
}

export const lineup = () =>
  Object.entries((S.room && S.room.lineup) || {})
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([, v]) => v)
    .filter(itemOf);

export const curItem = () => {
  const c = cur();
  return c ? itemOf(c.g) : null;
};

export const curMode = () => {
  const c = cur();
  const it = curItem();
  return it ? (it.modes.includes(c.mode) ? c.mode : it.modes[0]) : '';
};

export const curApp = () => {
  const it = curItem();
  return it && it.app ? APPS[it.app] : null;
};

// 遊戲自己的按鈕、表單、輸入框，寫法跟 actions.js 一樣；名稱要加遊戲的縮寫，才不會撞到
export const APP_ACT = {};
export const APP_FORM = {};
export const APP_INPUT = {};

export const isGo = (k) => Object.values(APPS).some((a) => (a.go || []).includes(k));

// 清掉一個遊戲上一次的進度；主持人自己設的東西（keep）留著
export function clearPlay(id) {
  const keep = (APPS[id] || {}).keep;
  if (!keep) return { [`play/${id}`]: null };
  const w = {};
  Object.keys(plays()[id] || {})
    .filter((k) => !keep.includes(k))
    .forEach((k) => {
      w[`play/${id}/${k}`] = null;
    });
  return w;
}

// 每 ms 毫秒跑一次，只有正在玩這個遊戲時才跑；投影開著就順便更新投影
export function whilePlaying(id, ms, fn) {
  setInterval(() => {
    if (!S.room || S.phase !== 'in') return;
    const it = curItem();
    if (!it || it.app !== id) return;
    fn();
    if (!$focus.hidden && fc() && fc().p === 'game') APPS[id].update();
  }, ms);
}
