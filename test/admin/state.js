// 管理入口的狀態。會變的東西都放在 S，別的檔案讀寫同一份。
export const S = {
  // 帳號
  me: null,
  isAdmin: false,
  authReady: false,
  showLogin: '', // busy＝登入中
  // 資料庫讀到的
  rooms: {},
  keys: {}, // 入場碼
  invites: {}, // 主持人邀請碼
  lib: {}, // 實體遊戲庫
  loadErr: '',
  online: true,
  everOnline: false,
  // 畫面
  tab: 'rooms',
  sel: '', // 打開哪一間房
  editing: '', // 正在改的實體遊戲 id，new＝新增
  showNew: false, // 開新房間的表單
  drafts: {}, // 輸入框打到一半的字，重畫時放回去
  busy: false,
  asking: '', // 正在等第二下確認的按鈕
  askedAt: 0,
};

export const INVITE_DAYS = 7; // 主持人連結幾天內有效；規則檔 hosts 也寫了同一個數字
