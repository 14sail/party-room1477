// 房間的狀態。會變、而且不只一個檔案用到的東西都放在 S；只有一個檔案用的留在那個檔案裡。
// 從 S.room 算出來的（玩家、隊伍、分數…）不存在這裡，用 data.js 的函式現算。
import { store } from '../shared/util.js';

export const params = new URLSearchParams(location.search);
export const ENTRY_KEY = params.get('k') || ''; // 網址上的入場碼
export const HOST_KEY = params.get('h') || ''; // 網址上的主持人邀請碼

export const S = {
  // 連線與身分
  code: (params.get('r') || store.get('room-last') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), // 房號
  uid: '',
  phase: 'boot', // boot、noroom、hostask、hostno、badinvite、badkey、nokey、in、lost、autherr
  hostYes: false, // 主持人連結：已經按了「我是主持人」
  online: true,
  everOnline: false,
  offset: 0, // 伺服器時間減手機時間
  // 資料庫讀到的
  room: null, // rooms/<房號> 整包
  entryKey: '', // 現在的入場碼（進了房就讀得到，管理者換了會跟著變）
  lib: {}, // 實體遊戲庫
  libErr: false, // 遊戲庫讀失敗
  // 畫面
  tab: '',
  drafts: {}, // 輸入框打到一半的字，重畫時放回去
  busy: false,
  asking: '', // 正在等第二下確認的按鈕
  askedAt: 0,
  openRow: '', // 計分榜打開加分的那一列
  padNeg: false, // 加分鍵盤切到扣分
  picked: [], // 一起加分選的：p:玩家、t:隊伍
  scoreTo: '', // 沒在玩遊戲時，一起加分要給個人還是隊伍
  pickedFor: '', // 已經幫主持人選過的那一局結果，不要重選
  multi: false, // 計分榜的「一次加很多人」打開
  sheet: '', // 從底部拉上來的面板：more 更多、me 我、help 怎麼主持（sheet.js）
  sec: '', // 「更多」展開的那一段
  setOpen: null, // 遊戲設定展開；null 是照進度自動
  linesOpen: false, // 下場玩的主持人：開始前的玩法說明展開
  screenOn: false, // 這支手機當電視，已經點過開始
  inviteOpen: false, // 頂端「邀請」打開的玩家入口
  avOpen: false, // 選形象
  avSkip: false,
  avNew: false, // 下場玩的主持人剛選完名字：接著選形象
  goKey: '', // 現在「下一步」那幾顆的動作，goAt 是換掉的時間：剛換掉先不收（防連點）
  goAt: 0,
  nameOpen: false,
  libOpen: null, // 遊戲庫清單展開
  newGame: false, // 新增遊戲的表單
  // 投影
  preview: false, // 主持人「在我手機看」
  leftFocus: store.get('room-left') || '', // 玩家自己關掉的那一次投影
  peek: false, // 換第一名時，投影暫時改放計分榜
  hostSound: store.get('room-sound') === '1', // 沒有電視時由主持人手機出聲
};
