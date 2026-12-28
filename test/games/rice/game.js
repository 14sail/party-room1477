// 米有那麼簡單：每隊一欄，題目克數、秤到的克數，公布時最接近的亮起來
import {
  $focus,
  APPS,
  APP_ACT,
  APP_INPUT,
  S,
  Sfx,
  askBtn,
  calm,
  plays,
  shape,
  sure,
  teams,
  write,
} from '../../room/api.js';

import about from './info.js';
import { esc, sleep, toast } from '../../shared/util.js';

const st = () => plays().rice || {};
const g = (v) => (Number.isInteger(v) ? v : null);
let shown = '';
APPS.rice = {
  ...about,
  go: ['rcOpen'], // 按了這些，電視就切到遊戲畫面
  art: '<path d="M60 82V30M42 82h36"/><g class="tilt"><path d="M24 34h72"/><path d="M24 34l-12 20h24zM96 34l-12 20h24z"/></g><circle class="fc drop" cx="21" cy="46" r="2.2"/><circle class="fc drop" style="--d:1" cx="25" cy="46" r="2.2"/><circle class="fc drop" style="--d:2" cx="29" cy="46" r="2.2"/><circle class="f2" cx="60" cy="26" r="4"/>',
  host() {
    const r = st();
    const ts = teams();
    if (ts.length < 2) return '<p class="banner info" style="margin-top:var(--space-md)">要先分隊（設定 → 隊伍）。</p>';
    const inp = (k, tid, label) => {
      const dk = `rc${k}${tid}`;
      if (S.drafts[dk] === undefined) S.drafts[dk] = g((r[k] || {})[tid]) === null ? '' : String(r[k][tid]);
      return `<label class="fld"><span class="small">${label}</span><input data-draft="${dk}" data-app="rice" data-k="${
        k
      }" data-t="${tid}" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="克"></label>`;
    };
    return (
      `<p class="sub">題目</p><div class="grid2">${ts
        .map((t) => inp('q', t.id, `${esc(t.n)}要裝`))
        .join('')}</div><p class="sub">秤到</p><div class="grid2">${ts
        .map((t) => inp('m', t.id, `${esc(t.n)}秤到`))
        .join('')}</div>` +
      `<div class="acts">${
        r.open
          ? '<button class="btn" data-act="rcOpen" data-d="0">收起結果</button>'
          : '<button class="btn go" data-act="rcOpen" data-d="1">公布</button>'
      }${askBtn('rcClear', '清空', '確定清空')}</div>`
    );
  },
  tv() {
    shown = '';
    return `<div class="fc-page rc">${teams()
      .map(
        (t) =>
          `<div class="rc-col tc${t.o}" data-t="${t.id}"><p class="rc-team">${shape(t.o)}${esc(
            t.n,
          )}</p><p class="rc-lab">目標</p><p class="rc-num rc-q"></p><p class="rc-lab">秤到</p><p class="rc-num rc-m"></p><p class="rc-diff"></p><p class="rc-badge"></p></div>`,
      )
      .join('')}</div>`;
  },
  update() {
    const r = st();
    const page = $focus.querySelector('.rc');
    if (!page) return;
    teams().forEach((t) => {
      const col = page.querySelector(`[data-t="${t.id}"]`);
      if (!col) return;
      const q = g((r.q || {})[t.id]);
      const m = g((r.m || {})[t.id]);
      col.querySelector('.rc-q').innerHTML = q === null ? '？' : `${q}<small>克</small>`;
      col.querySelector('.rc-m').innerHTML = m === null ? '？' : `${m}<small>克</small>`;
    });
    const k = r.open ? JSON.stringify([r.q, r.m]) : '';
    if (k === shown) return;
    shown = k;
    page.querySelectorAll('.rc-diff,.rc-badge').forEach((el) => {
      el.innerHTML = '';
    });
    page.querySelectorAll('.rc-col').forEach((el) => el.classList.remove('won'));
    if (k) reveal(r, page, k);
  },
};

async function reveal(r, page, my) {
  const gap = (tid) =>
    g((r.q || {})[tid]) !== null && g((r.m || {})[tid]) !== null ? Math.abs(r.m[tid] - r.q[tid]) : Infinity;
  const ts = teams();
  const best = Math.min(...ts.map((t) => gap(t.id)));
  Sfx.play('roll');
  const t0 = performance.now();
  const dur = calm.matches ? 1 : 3500;
  while (true) {
    if (shown !== my || !page.isConnected) return;
    const p = Math.min(1, (performance.now() - t0) / dur);
    const e = 1 - Math.pow(1 - p, 2);
    ts.forEach((t) => {
      const el = page.querySelector(`[data-t="${t.id}"] .rc-diff`);
      if (el && gap(t.id) < Infinity) el.textContent = `差 ${Math.round(gap(t.id) * e)} 克`;
    });
    if (p >= 1) break;
    await sleep(40);
  }
  ts.forEach((t) => {
    const col = page.querySelector(`[data-t="${t.id}"]`);
    if (!col) return;
    if (gap(t.id) < Infinity) col.querySelector('.rc-diff').textContent = gap(t.id) ? `差 ${gap(t.id)} 克` : '剛剛好！';
    if (best < Infinity && gap(t.id) === best) {
      col.classList.add('won');
      col.querySelector('.rc-badge').innerHTML = '<span class="rc-win">最接近！</span>';
    }
  });
  Sfx.play('cheer');
}

APP_ACT.rcOpen = (d) => write({ 'play/rice/open': d.d === '1' ? true : null });
sure.rcClear = () => {
  Object.keys(S.drafts)
    .filter((k) => /^rc[qm]/.test(k))
    .forEach((k) => delete S.drafts[k]);
  return write({ 'play/rice': null }, '已清空');
};

const timers = {};
APP_INPUT.rice = (el) => {
  const k = el.dataset.k;
  const tid = el.dataset.t;
  const id = k + tid;
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => {
    const s = (el.value || '').normalize('NFKC').trim();
    const n = Number(s);
    if (s === '') write({ [`play/rice/${k}/${tid}`]: null });
    else if (Number.isInteger(n) && n >= 0 && n <= 99999) write({ [`play/rice/${k}/${tid}`]: n });
    else toast('請輸入克數');
  }, 300);
};
