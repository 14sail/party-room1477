// 三個頁面共用的小工具。這裡不碰資料庫，也不放任何一頁專用的東西。

export const $ = (id) => document.getElementById(id);

// 圖片、音效放在網站根目錄；測試站在 /test/ 底下，要往上一層
export const ASSETS = /\/test\//.test(location.pathname) ? '../' : '';

// 存在這台裝置的設定；無痕模式存不進去也不能壞掉
export const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    } catch (e) {}
  },
};

// 使用者打的字放進 HTML 之前一定要過這個
export const esc = (s) =>
  String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// 文字大約幾個中文字寬，給 CSS 的 --fit 縮字用。回傳的是字串，要加減先轉數字（FE-01）
export const fit = (t) =>
  [...String(t)].reduce((w, c) => w + (/[A-Z]/.test(c) ? 0.74 : /[ -~]/.test(c) ? 0.62 : 1), 0).toFixed(2);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 毫秒 → 分:秒
export const clock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

// n 碼的隨機代碼，從 abc 裡挑
export function rand(n, abc) {
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => abc[x % abc.length]).join('');
}

export function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 畫面下方跳出來的一句話（每頁都有 <div id="toast">）
let toastTimer;
export function toast(t) {
  $('toast').textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast').textContent = '';
  }, 2600);
}

export async function copyText(text) {
  // 有些瀏覽器（iPhone、LINE 內建）擋剪貼簿：改用選取再複製，失敗要說，不能假裝「已複製」讓人貼到舊的內容
  try {
    await navigator.clipboard.writeText(text);
    toast('已複製');
    return;
  } catch (e) {}
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(t);
  t.focus();
  t.select();
  t.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {}
  t.remove();
  toast(ok ? '已複製' : '複製不了，請長按連結自己複製');
}

// 當電視用的那台不要自己關螢幕；切出去再回來要重新呼叫一次
export async function keepAwake() {
  try {
    if ('wakeLock' in navigator) await navigator.wakeLock.request('screen');
  } catch (e) {}
}

// iOS Safari 要有 touch 監聽，按下去的 :active 變色才會出現（SPEC 第 2 節）
document.addEventListener('touchstart', () => {}, { passive: true });
