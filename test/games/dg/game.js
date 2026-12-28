// 我畫我猜：系統念 16 個要畫的東西（電視只顯示第幾個），念完出 5 題「第幾個畫什麼／○○是第幾個」，
// 倒數後手機搶答、輸入答案，系統判對錯；主持人畫面上看不到答案（題目在資料庫裡是打亂過的編號）。題庫與判答在 quiz.js
import { serverTimestamp } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  APP_FORM,
  S,
  Sfx,
  askBtn,
  hostPlays,
  info,
  myPid,
  nameOf,
  player,
  plays,
  refresh,
  sNow,
  soundOn,
  sure,
  tvOffBanner,
  whilePlaying,
  write,
} from '../../room/api.js';

import about from './info.js';
import { COUNT, GRP, N, cn, dgPick, nameAt, qAns, qText, qs, right, seq } from './quiz.js';
import { esc, fit, shuffle, toast } from '../../shared/util.js';

const st = () => plays().dg || {};
// 時間（毫秒）：開始倒數、念題目、搶答倒數；QN＝一局問幾題
const QN = 5;
const CD = 5000;
const QREAD = 4000;
const QCD = 3000;
const GAPS = { 1: '1 秒', 2: '2 秒', 3: '3 秒' };

// 這一題現在輪到誰：照搶答先後，答錯的跳過；有人答對就結束
function judge(s, i) {
  const q = qs(s)[i];
  if (!q) return { q: null, list: [] };
  const buzz = (s.buzz || {})[i] || {};
  const ans = (s.ans || {})[i] || {};
  const list = Object.entries(buzz)
    .filter(([, b]) => player(b.p))
    .sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
    .map(([u, b]) => ({ u, p: b.p, a: ans[u] ? ans[u].a : null }));
  let now = null;
  let win = null;
  for (const r of list) {
    if (r.a === null) {
      now = r;
      break;
    }
    r.ok = right(s, q, r.a);
    if (r.ok) {
      win = r;
      break;
    }
  }
  return { q, list, now: win ? null : now, win, done: !!win || !!(s.rv || {})[i] };
}

function stage(s) {
  if (!s.st) return 'idle';
  if (s.end) return 'end';
  const t = sNow();
  if (t < s.st) return 'cd';
  if (t < s.st + COUNT * s.gap) return 'read';
  if (s.qi === undefined || s.qi === null) return 'drawn';
  if (judge(s, s.qi).done) return 'done';
  if (t < s.qt + QREAD) return 'ask';
  if (t < s.qt + QREAD + QCD) return 'qcd';
  return 'buzz';
}

const curK = (s) => Math.min(COUNT - 1, Math.floor((sNow() - s.st) / s.gap));

const big = (s) => {
  const p = stage(s);
  if (p === 'cd') return String(Math.ceil((s.st - sNow()) / 1000));
  if (p === 'qcd') return String(Math.ceil((s.qt + QREAD + QCD - sNow()) / 1000));
  return '';
};

const qHead = (s) => `第 ${s.qi + 1} / ${QN} 題`;

const dots = (s) => {
  const k = stage(s) === 'read' ? curK(s) : COUNT;
  return `<div class="dg-dots" aria-hidden="true">${Array.from(
    { length: COUNT },
    (_, i) => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`,
  ).join('')}</div>`;
};

// 搶答之後的結果列（主持人、手機、電視共用）：答案只在答對或公布之後才出現
function resultHtml(s, i) {
  const j = judge(s, i);
  if (!j.q) return '';
  let h = `<ol class="dg-res">${j.list
    .map(
      (r) =>
        `<li class="item${r.ok ? ' ok' : r.a !== null ? ' no' : ''}"><span class="who"><b>${esc(
          nameOf(r.p),
        )}</b><span class="soft small">${
          r.a === null ? (j.now && j.now.u === r.u ? '作答中' : '排隊中') : `答「${esc(r.a)}」`
        }</span></span>${
          r.a === null ? '' : `<span class="tag${r.ok ? ' on' : ''}">${r.ok ? '答對' : '答錯'}</span>`
        }</li>`,
    )
    .join('')}</ol>`;
  if (j.done) h += `<p class="dg-ans">答案：<b>${esc(qAns(s, j.q))}</b></p>`;
  return h;
}

const mineBuzz = (s) => ((s.buzz || {})[s.qi] || {})[S.uid];

function buzzArea(s) {
  // 手機：搶答鈕或作答框
  const p = stage(s);
  const j = judge(s, s.qi);
  const me = myPid();
  if (!me) return '<p class="soft" style="margin-top:var(--space-md)">先選名字才能搶答。</p>';
  if (p === 'buzz' && j.now && j.now.u === S.uid)
    return '<form data-form="dgAns" class="dg-form"><label class="fld"><span>你搶到了！答案是？</span><input id="f-dg" data-draft="dgAns" maxlength="20" autocomplete="off" enterkeyhint="send"></label><div class="acts"><button class="btn go">送出</button></div></form>';
  if (p === 'buzz' && !mineBuzz(s)) return '<button class="btn go stp-btn" data-act="dgBuzz">搶答！</button>';
  if (p === 'qcd' || p === 'ask')
    return `<button class="btn go stp-btn" data-act="dgBuzz" disabled>${big(s) || '準備'}</button>`;
  return '';
}

APPS.dg = {
  ...about,
  go: ['dgStart', 'dgQ'], // 按了這些，電視就切到遊戲畫面
  art: '<rect class="ln" style="--l:260" x="12" y="14" width="66" height="64" rx="5"/><path class="ln a2" style="--l:110;--d:2" d="M29 46a16 16 0 1 0 32 0a16 16 0 1 0-32 0"/><circle class="f2 blink" cx="39" cy="42" r="2.6"/><circle class="f2 blink" style="--d:1" cx="51" cy="42" r="2.6"/><path class="ln a2" style="--l:30;--d:4" d="M38 52q7 6 14 0"/><g class="bob"><path d="M86 70l20-36 9 5-20 36-11 5z"/><path class="ac" d="M101 43l9 5"/></g><circle class="fc blink" cx="94" cy="16" r="3"/><circle class="fa blink" style="--d:3" cx="108" cy="24" r="2.4"/>',
  host() {
    const s = st();
    const p = stage(s);
    let h =
      !info().tv && !S.hostSound
        ? '<p class="banner info" style="margin-top:var(--space-sm)">沒有電視，由你的手機念題：先打開右上角的聲音</p>'
        : '';
    if (p !== 'idle' && p !== 'end') h += tvOffBanner();
    else if (info().tv)
      h += '<p class="banner info" style="margin-top:var(--space-sm)">電視要先點「開始觀賽」才有聲音</p>';
    if (p === 'idle' || p === 'end') {
      const gap = S.drafts.dgGap || (GAPS[(s.gap || 0) / 1000] ? String(s.gap / 1000) : '2');
      h += `<p class="sub">每個間隔</p><div class="seg">${Object.entries(GAPS)
        .map(
          ([k, t]) => `<button class="btn sm" data-act="dgGap" data-d="${k}" aria-pressed="${gap === k}">${t}</button>`,
        )
        .join('')}</div>`;
      h += `<div class="acts"><button class="btn go big-go" data-act="dgStart">${
        p === 'end' ? '再一局' : '開始念題'
      }</button></div>`;
      return h;
    }
    if (p === 'cd' || p === 'read') {
      h += `<p class="stp-tg">${
        p === 'cd' ? '準備' : `念到第 <b class="dg-k">${curK(s) + 1}</b> / ${COUNT} 個`
      }</p>${dots(s)}`;
      return `${h}<div class="acts">${askBtn('dgStop', '這局不算', '確定不算')}</div>`;
    }
    const next = s.qi === undefined || s.qi === null ? 0 : s.qi + 1;
    if (s.qi !== undefined && s.qi !== null) {
      h += `<p class="stp-tg">${qHead(s)}</p><p class="dg-q">${esc(qText(s, qs(s)[s.qi]))}</p>`;
      if (p === 'ask' || p === 'qcd') h += `<p class="turn">${p === 'ask' ? '念題中' : `倒數 ${big(s)}`}</p>`;
      if (p === 'buzz' && !judge(s, s.qi).list.length) h += '<p class="turn">等人搶答</p>';
      if (hostPlays() && myPid()) h += buzzArea(s);
      h += resultHtml(s, s.qi);
      if (p !== 'done') h += '<div class="acts"><button class="btn" data-act="dgReveal">公布答案</button></div>';
    } else h += '<p class="stp-tg">畫完了</p>';
    h += `<div class="acts">${
      next < QN
        ? p === 'done' || p === 'drawn'
          ? `<button class="btn go big-go" data-act="dgQ">出第 ${next + 1} 題</button>`
          : ''
        : p === 'done'
          ? '<button class="btn go" data-act="dgEnd">公布全部答案</button>'
          : ''
    }</div>`;
    return `${h}<div class="acts">${askBtn('dgStop', '這局不算', '確定不算')}</div>`;
  },
  phone() {
    const s = st();
    const p = stage(s);
    if (p === 'idle') return '<p class="soft" style="margin-top:var(--space-md)">等主持人開始。</p>';
    if (p === 'cd') return `<p class="stp-tg">準備紙筆</p><p class="stp-n dg-live">${big(s)}</p>`;
    if (p === 'read')
      return `<p class="stp-tg">畫第 <b class="dg-k">${curK(s) + 1}</b> 個</p>${dots(
        s,
      )}<p class="soft" style="text-align:center;margin-top:var(--space-sm)">聽電視念，畫在紙上</p>`;
    if (p === 'drawn')
      return '<p class="stp-tg">畫完了！</p><p class="soft" style="text-align:center">等主持人出題</p>';
    if (p === 'end') return `<p class="stp-tg">全部答案</p>${allList(s)}`;
    return `<p class="stp-tg">${qHead(s)}</p><p class="dg-q">${esc(qText(s, qs(s)[s.qi]))}</p>${buzzArea(
      s,
    )}${resultHtml(s, s.qi)}`;
  },
  tv() {
    seen = '';
    return '<div class="fc-page fc-dg"><p class="dg-top"></p><p class="dg-mid"></p><p class="stp-sub"></p><div class="dg-box"></div></div>';
  },
  update() {
    const page = $focus.querySelector('.fc-dg');
    if (!page) return;
    const s = st();
    const p = stage(s);
    const j = s.qi !== undefined && s.qi !== null ? judge(s, s.qi) : null;
    const top =
      p === 'idle'
        ? '我畫我猜'
        : p === 'cd'
          ? '準備紙筆，畫 16 格'
          : p === 'read'
            ? `第 ${curK(s) + 1} / ${COUNT} 個`
            : p === 'drawn'
              ? '畫完了！'
              : p === 'end'
                ? '全部答案'
                : qHead(s);
    let mid = '';
    let midCls = '';
    let sub = '';
    if (p === 'idle') sub = '等主持人開始';
    else if (p === 'cd') {
      mid = big(s);
      midCls = 'num';
    } else if (p === 'read') {
      mid = String(curK(s) + 1);
      midCls = 'num';
    } else if (p === 'drawn') sub = '等主持人出題';
    else if (p !== 'end') {
      mid = qText(s, j.q);
      if (p === 'qcd') sub = `倒數 ${big(s)}`;
      else if (p === 'buzz') sub = j.now ? `${nameOf(j.now.p)} 搶到了！作答中` : '搶答！';
    }
    page.querySelector('.dg-top').textContent = top;
    const m = page.querySelector('.dg-mid');
    if (m.textContent !== mid) m.textContent = mid;
    m.className = `dg-mid ${midCls}`;
    m.style.setProperty('--fit', fit(mid));
    page.querySelector('.stp-sub').textContent = sub;
    const k =
      p === 'read' || p === 'cd'
        ? `dots${p === 'read' ? curK(s) : ''}`
        : p === 'end'
          ? 'end'
          : j
            ? `q${s.qi}${JSON.stringify([j.list, j.done])}`
            : '';
    const box = page.querySelector('.dg-box');
    if (box.dataset.k !== k) {
      box.dataset.k = k;
      box.innerHTML = p === 'read' || p === 'cd' ? dots(s) : p === 'end' ? allList(s) : j ? resultHtml(s, s.qi) : '';
    }
    // 聲音：倒數、念到下一個、開始搶答、有人搶到、答對答錯
    const win = j && j.win ? j.win.u : '';
    const wrong = j ? j.list.filter((r) => r.ok === false).length : 0;
    const sk = [p, big(s), p === 'read' ? curK(s) : '', j ? j.list.length : 0, win, wrong].join('|');
    if (seen && sk !== seen) {
      const [pp, pb, , pn, pw, pr] = seen.split('|');
      if ((p === 'cd' || p === 'qcd') && big(s) !== pb) Sfx.play('tap');
      if (p === 'buzz' && pp !== 'buzz') Sfx.play('bell');
      if (j && j.list.length > Number(pn) && pp === p) Sfx.play('ding', 0.7);
      if (win && win !== pw) Sfx.play('fanfare');
      else if (wrong > Number(pr) && pp === p) Sfx.play('fail');
      if (p === 'end' && pp !== 'end') Sfx.play('sparkle');
    }
    seen = sk;
  },
  sound() {},
};

const allList = (s) =>
  `<ol class="dg-all">${seq(s)
    .map((_, k) => `<li><b>${k + 1}</b>${esc(nameAt(s, k))}</li>`)
    .join('')}</ol>`;
let seen = '';
let lastSk = '';
let said = '';
// 語音：只有出聲的那台念（電視；沒電視時主持人手機）
let voice = null;

const pickVoice = () => {
  const all = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
  const v = all.filter((x) => x.localService).concat(all.filter((x) => !x.localService));
  voice =
    v.find((x) => /zh[-_]TW/i.test(x.lang)) ||
    v.find((x) => /zh[-_](HK|Hant)/i.test(x.lang)) ||
    v.find((x) => /^zh/i.test(x.lang)) ||
    null;
};

if (window.speechSynthesis) {
  pickVoice();
  speechSynthesis.addEventListener('voiceschanged', pickVoice);
}

function say(t) {
  if (!window.speechSynthesis || !soundOn()) return;
  const u = new SpeechSynthesisUtterance(t);
  u.lang = voice ? voice.lang : 'zh-TW';
  if (voice) u.voice = voice;
  u.rate = 1.15;
  u.pitch = 1.4;
  // iOS 上先 cancel 再馬上 speak 常常被吞掉：只有還在念的時候才 cancel；留住 u 免得被回收而中斷
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  try {
    speechSynthesis.resume();
  } catch (e) {}
  u.onend = u.onerror = () => Sfx.kick(); // 念完把音效通道接回來
  say.u = u;
  speechSynthesis.speak(u);
}

function speakTick(s) {
  const p = stage(s);
  let key = '';
  let text = '';
  if (p === 'read') {
    const k = curK(s);
    if (sNow() - (s.st + k * s.gap) < Math.min(2500, s.gap)) {
      key = `${s.t}:i${k}`;
      text = s.gap >= 3000 ? `第${cn(k + 1)}個！${nameAt(s, k)}！` : `${nameAt(s, k)}！`;
    }
  } else if (p === 'drawn' && sNow() - (s.st + COUNT * s.gap) < 3000) {
    key = `${s.t}:drawn`;
    text = '畫完了！';
  } else if (p === 'ask' && sNow() - s.qt < 2500) {
    key = `${s.t}:q${s.qi}:${s.qt}`;
    text = `第${cn(s.qi + 1)}題！${qText(s, qs(s)[s.qi])
      .replace(/[「」]/g, '')
      .replace(/ (\d+) /, (_, n) => cn(Number(n)))}`;
  } else if (p === 'buzz' && sNow() - (s.qt + QREAD + QCD) < 1500) {
    key = `${s.t}:go${s.qi}:${s.qt}`;
    text = '搶答！';
  }
  if (key && key !== said) {
    said = key;
    say(text);
  }
}

whilePlaying('dg', 150, () => {
  const s = st();
  const p = stage(s);
  speakTick(s);
  document.querySelectorAll('#app .dg-live').forEach((el) => {
    const v = big(s);
    if (el.textContent !== v) el.textContent = v;
  });
  const sk = p + (p === 'read' ? curK(s) : '') + (p === 'qcd' || p === 'cd' ? big(s) : '');
  if (sk !== lastSk) {
    lastSk = sk;
    if (S.tab === 'game' || S.tab === 'me') refresh();
  }
});

APP_ACT.dgGap = (d) => {
  S.drafts.dgGap = d.d;
};

APP_ACT.dgStart = () => {
  const pick = dgPick();
  const o = Math.floor(Math.random() * N);
  const sim = shuffle(pick.map((i, k) => (GRP[i] >= 0 ? k : -1)).filter((k) => k >= 0)).slice(0, 3);
  const pos = shuffle(
    sim.concat(shuffle(pick.map((_, k) => k).filter((k) => !sim.includes(k))).slice(0, QN - sim.length)),
  );
  const ty = ['w', 'w', 'w', 'n', 'n'].sort(() => Math.random() - 0.5);
  const gap = Number(S.drafts.dgGap || (GAPS[(st().gap || 0) / 1000] ? st().gap / 1000 : 2)) * 1000;
  return write({
    'play/dg': {
      seq: pick.map((i) => (i + o) % N).join(','),
      o,
      q: pos.map((k, i) => ty[i] + k).join(','),
      gap,
      st: sNow() + CD,
      t: sNow(),
    },
  });
};

APP_ACT.dgQ = () => {
  const s = st();
  const i = s.qi === undefined || s.qi === null ? 0 : s.qi + 1;
  if (i >= QN) return false;
  return write({ 'play/dg/qi': i, 'play/dg/qt': sNow() });
};

APP_ACT.dgReveal = () => {
  const s = st();
  return write({ [`play/dg/rv/${s.qi}`]: true });
};

APP_ACT.dgEnd = () => write({ 'play/dg/end': true });
APP_ACT.dgBuzz = () => false;
sure.dgStop = () => write({ 'play/dg': null }, '已取消');

// 按下去那一刻就算（用伺服器時間排先後）
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-act=dgBuzz]');
  if (!b || b.disabled) return;
  const s = st();
  const pid = myPid();
  if (stage(s) !== 'buzz' || !pid || mineBuzz(s)) return;
  e.preventDefault();
  b.disabled = true;
  b.textContent = '搶了！';
  write({ [`play/dg/buzz/${s.qi}/${S.uid}`]: { p: pid, at: serverTimestamp() } });
});

APP_FORM.dgAns = async () => {
  const s = st();
  const a = (S.drafts.dgAns || '').trim().slice(0, 20);
  const pid = myPid();
  if (!a) {
    toast('先打答案');
    return false;
  }
  if (await write({ [`play/dg/ans/${s.qi}/${S.uid}`]: { p: pid, a } })) S.drafts.dgAns = '';
};
