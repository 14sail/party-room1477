// 內建遊戲的清單，順序就是畫面上的順序。新增遊戲：開一個資料夾，再到這裡加一行 import、放進 GAMES。
import rice from './rice/info.js';
import bottle from './bottle/info.js';
import mime from './mime/info.js';
import c24 from './c24/info.js';
import c4 from './c4/info.js';
import stop from './stop/info.js';
import dg from './dg/info.js';
import blink from './blink/info.js';
import boom from './boom/info.js';

export const GAMES = [rice, bottle, mime, c24, c4, stop, dg, blink, boom];

// 對陣方式
export const MODES = { solo: '個人各自玩', duel: '人對人', team: '隊對隊', all: '全隊一起' };
// 房間裡選玩法的按鈕，字要短
export const MODE_BTN = { solo: '個人', duel: '人對人', team: '隊伍', all: '全隊一起' };
