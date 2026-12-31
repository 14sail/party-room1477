// 比手畫腳的狀態與時間計算。資料在 charades/<代碼>/，格式見 SPEC.md 第 5 節。
import { store } from '../shared/util.js';

// 會變的東西都放在 S，別的檔案讀寫同一份
export const S = {
  mode: '', // ''＝首頁、join＝輸入代碼、tv＝畫面、ctl＝按鈕
  sub: '', // 按鈕手機的子頁：bank＝題庫
  code: '', // 4 碼配對代碼
  g: null, // charades/<代碼> 的資料
  loaded: false, // g 讀到了沒
  uid: '',
  online: false,
  everOnline: false,
  offset: 0, // 伺服器時間減手機時間
  err: '',
  joinErr: '',
  busy: false,
  asking: '', // 正在等第二下確認的按鈕
  gate: false, // 重新打開的畫面：要先點一下才能出聲
};

export const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 沒有 I L O 0 1，念出來、打進去都不會混

export const clean = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .split('')
    .filter((c) => ABC.includes(c))
    .join('')
    .slice(0, 4);
const CD = 3000;
export const MINS = [1, 2, 3, 4, 5];
export const sNow = () => Date.now() + S.offset;

export const mins = () => {
  const m = Number(store.get('ch-min'));
  return MINS.includes(m) ? m : 3;
};

export const alive = () => !!(S.g && S.g.t);
export const cnt = (k) => (S.g && S.g[k] ? Object.keys(S.g[k]).length : 0);

export function phaseOf(x) {
  if (!x || !x.st) return 'idle';
  const t = sNow() - x.st;
  return t < CD ? 'cd' : x.en || t >= CD + (x.len || 180) * 1000 ? 'end' : 'run';
}

// 時間剛到的那一下多半是還在按「答對」：同一個位置的「再一局」先不收 1 秒
export const justEnded = (x) => phaseOf(x) === 'end' && sNow() - (x.en || x.st + CD + (x.len || 180) * 1000) < 1000;

export const left = (x) => Math.max(0, CD + (x.len || 180) * 1000 - (sNow() - x.st));
export const digit = (x) => Math.max(1, Math.ceil((CD - (sNow() - x.st)) / 1000));

export const lines = (x) =>
  String((x && x.log) || '')
    .split('\n')
    .filter(Boolean)
    .map((l) => ({ ok: l[0] === '1', w: l.slice(1) }));
export const linkFor = (c) => `${location.origin + location.pathname}?c=${c}`;
// 網址帶代碼＝按鈕；這台上次是畫面＝接著當畫面
const P = new URLSearchParams(location.search);
const urlCode = clean(P.get('c'));
if (urlCode.length === 4) {
  S.mode = 'ctl';
  S.code = urlCode;
} else if (store.get('ch-role') === 'tv' && clean(store.get('ch-code')).length === 4) {
  S.mode = 'tv';
  S.code = clean(store.get('ch-code'));
  S.gate = true;
}
