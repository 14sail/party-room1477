// 真人角色：管理入口勾選、房間選形象共用。[代號, 名字, 檔名]；代號存在資料庫裡，不能改。
import { ASSETS } from './util.js';

export const CHARS = [
  ['lin', '林寶', 'jiugui'],
  ['mei', '妹', 'mei'],
  ['xiaoa', '小a', 'xiaoa'],
  ['tong', '彤彤姊', 'tong'],
  ['laoda', '老大寶', 'laoda'],
  ['erduo', '大耳朵寶', 'erduo'],
  ['geng', '耿', 'geng'],
  ['cai', '菜老闆', 'cai'],
  ['huang', '黃', 'huang'],
  ['yuanzhang', '園長', 'yuanzhang'],
  ['ziling', '紫綾', 'ziling'],
  ['nuxu', '女婿', 'nuxu'],
  ['di', '梁弟', 'di-hi'],
];

// info.chars（逗號分隔的代號）轉成這間房勾選的角色；沒有這欄就是一個都沒勾
export const charsOn = (s) =>
  new Set(
    String(s || '')
      .split(',')
      .filter(Boolean),
  );

// 梁弟的圖是橫的，其他都是 240 見方
export const charImg = (file, cls) =>
  `<img class="${cls}" src="${ASSETS}game-chars/${file}.webp" ${
    file === 'di-hi' ? 'width="783" height="520"' : 'width="240" height="240"'
  } alt="" aria-hidden="true">`;
