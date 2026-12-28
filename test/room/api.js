// 遊戲可以用的東西。games/ 底下的檔案只從這裡和 shared/ 拿，不要直接引用 room/ 的其他檔案：
// 這樣改房間的時候，只要這份清單的行為不變，遊戲就不會壞。
export { S } from './state.js'; // 狀態：S.room 整包資料、S.drafts 輸入中的字、S.uid、S.tab…
export { $focus } from './page.js'; // 投影那一層
export {
  sNow, // 伺服器現在幾點（倒數、搶答都用這個）
  info, // 房間設定
  role, // host、tv、player
  hostPlays, // 主持人自己也下場玩
  myPid, // 這支手機是哪個玩家
  players,
  player,
  nameOf,
  teams,
  team,
  teamName,
  members,
  plays, // 每個遊戲存的進度：plays().<代號>
  fc, // 現在投影什麼
} from './data.js';

export { write, tx, base, db } from './db.js'; // 寫入。路徑從房間底下算起，例如 play/<代號>/open
export { APPS, APP_ACT, APP_FORM, APP_INPUT, curItem, curMode, whilePlaying } from './catalog.js'; // 登記遊戲
export { sure } from './actions.js'; // 要按兩下確認的按鈕
export { refresh, askBtn } from './render.js';
export { tvOffBanner } from './host.js';
export { Sfx, soundOn } from './sound.js';
export { shape, face, calm } from './look.js';
