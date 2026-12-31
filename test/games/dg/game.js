// 我畫我猜：系統念 16 個要畫的東西（電視只顯示第幾個），念完出 5 題「第幾個畫什麼／○○是第幾個」，
// 倒數後手機搶答、輸入答案，系統判對錯；只主持的人可以按「看答案」，下場玩的看不到（題目在資料庫裡是打亂過的編號）。題庫與判答在 quiz.js
import { serverTimestamp } from '../../shared/firebase.js';
import {
  $focus,
  APPS,
  APP_ACT,
  APP_FORM,
  S,
  Sfx,
  askBtn,
  canPeek,
  capOnly,
  hostPlays,
  info,
  myPid,
  nameOf,
  players,
  plays,
  refresh,
  role,
  sNow,
  shape,
  sideOf,
  soundOn,
  sure,
  team,
  teamPlay,
  whilePlaying,
  whyNot,
  write,
} from '../../room/api.js';

import about from './info.js';
import { COUNT, GRP, N, cn, dgPick, nameAt, qAns, qText, qs, right, seq } from './quiz.js';
import { $, esc, fit, shuffle, toast } from '../../shared/util.js';

const st = () => plays().dg || {};
// 時間（毫秒）：開始倒數、念題目、搶答倒數；QN＝一局問幾題
const QN = 5;
const CD = 5000;
const QREAD = 4000;
const QCD = 3000;
const GAPS = { 1: '1 秒', 2: '2 秒', 3: '3 秒' };

// 這一題現在輪到誰：照搶答先後，答錯的跳過；有人答對就結束。
// 隊伍玩時一隊只算最先搶到的人：他答錯，全隊這題就不能再答
function judge(s, i) {
  const q = qs(s)[i];
  if (!q) return { q: null, list: [] };
  const buzz = (s.buzz || {})[i] || {};
  const ans = (s.ans || {})[i] || {};
  const list = Object.entries(buzz)
    .map(([u, b]) => ({ u, p: b.p, at: b.at || 0, side: sideOf(b.p), a: ans[u] ? ans[u].a : null }))
    .filter((r) => r.side)
    .sort((a, b) => a.at - b.at)
    .filter((r, k, l) => l.findIndex((x) => x.side === r.side) === k);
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

const fullName = (r) => `${teamPlay() ? `${team(r.side).n} ` : ''}${nameOf(r.p)}`;
const qHead = (s) => `第 ${s.qi + 1} / ${QN} 題`;

const dots = (s) => {
  const k = stage(s) === 'read' ? curK(s) : COUNT;
  return `<div class="dg-dots" aria-hidden="true">${Array.from(
    { length: COUNT },
    (_, i) => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`,
  ).join('')}</div>`;
};

const ansHtml = (s, q) => `<p class="dg-ans">答案：<b>${esc(qAns(s, q))}</b></p>`;

// 搶答之後的結果列（主持人、手機、電視共用）：答案只在答對或公布之後才出現
function resultHtml(s, i) {
  const j = judge(s, i);
  if (!j.q) return '';
  let h = `<ol class="dg-res">${j.list
    .map(
      (r) =>
        `<li class="item${r.ok ? ' ok' : r.a !== null ? ' no' : ''}${
          teamPlay() ? ` tc${team(r.side).o}` : ''
        }">${teamPlay() ? shape(team(r.side).o) : ''}<span class="who"><b style="--fit:${fit(fullName(r))}">${esc(
          fullName(r),
        )}</b><span class="soft small">${
          r.a === null ? (j.done ? '沒答到' : j.now && j.now.u === r.u ? '作答中' : '排隊中') : `答「${esc(r.a)}」`
        }</span></span>${
          r.a === null ? '' : `<span class="tag${r.ok ? ' on' : ''}">${r.ok ? '答對' : '答錯'}</span>`
        }</li>`,
    )
    .join('')}</ol>`;
  if (j.done) h += ansHtml(s, j.q);
  return h;
}

const mineBuzz = (s) => ((s.buzz || {})[s.qi] || {})[S.uid];

// 能用手機作答的有哪幾邊（個人玩一人一邊）：問號要知道大家答完了沒
const sidesIn = () => [
  ...new Set(
    players()
      .filter((p) => p.by && (!teamPlay() || !capOnly() || (team(sideOf(p.id)) || {}).cap === p.id))
      .map((p) => sideOf(p.id))
      .filter(Boolean),
  ),
];

// 這支手機還能搶、或搶到了還沒答（排在別人後面也算）：公布前要多問一次
function unanswered(s) {
  const j = judge(s, s.qi);
  if (j.list.some((r) => r.u === S.uid && r.a === null)) return '你還沒答，確定？';
  return !whyNot() && !j.list.some((r) => r.side === sideOf(myPid())) && '你還沒搶，確定？';
}

// 搶答時問號說的話；都答錯、沒有人能再搶才是「現在按「公布答案」」
function buzzTip(s) {
  const j = judge(s, s.qi);
  if (hostPlays()) {
    if (j.now && j.now.u === S.uid) return '打好答案，按「送出」';
    if (j.list.some((r) => r.u === S.uid && r.a === null)) return '等前面的人答完';
    if (!whyNot() && unanswered(s)) return '會的就按「搶答！」';
  }
  if (j.now) return '等搶到的人答完';
  return sidesIn().some((id) => !j.list.some((r) => r.side === id)) ? '等人搶答，都不會再公布' : '';
}

const soundTip = () =>
  !info().tv && !S.hostSound
    ? '<p class="banner info" style="margin-top:var(--space-sm)">沒有電視，由你的手機念題：先打開右上角的聲音</p>'
    : '';
const tvTip = () =>
  info().tv ? '<p class="banner info" style="margin-top:var(--space-sm)">電視要先點「開始觀賽」才有聲音</p>' : '';

const soft = (t) => `<p class="soft" style="margin-top:var(--space-md)">${esc(t)}</p>`;

// 手機：搶答鈕、作答框，或為什麼不能搶
function buzzArea(s) {
  const p = stage(s);
  if (p === 'done') return '';
  const why = whyNot();
  if (p !== 'buzz')
    return why ? soft(why) : `<button class="btn go stp-btn" data-act="dgBuzz" disabled>${big(s) || '準備'}</button>`;
  const j = judge(s, s.qi);
  const r = j.list.find((x) => x.side === sideOf(myPid()));
  if (r && r.a !== null) return teamPlay() ? '<p class="turn">你的隊這題不能再答</p>' : '';
  if (r && r.u !== S.uid) return `<p class="turn">${esc(nameOf(r.p))} 搶到了</p>`;
  if (r && j.now === r)
    return '<form data-form="dgAns" class="dg-form"><label class="fld"><span>你搶到了！答案是？</span><input id="f-dg" data-draft="dgAns" maxlength="20" autocomplete="off" enterkeyhint="send"></label><div class="acts"><button class="btn go">送出</button></div></form>';
  if (r || mineBuzz(s)) return '';
  return why ? soft(why) : '<button class="btn go stp-btn" data-act="dgBuzz">搶答！</button>';
}

const qKey = (s) => `${s.t}:${s.qi}`;
let peek = ''; // 主持人打開看答案的那一題（qKey），換題就自動藏回去

APPS.dg = {
  ...about,
  go: ['dgStart', 'dgQ'], // 按了這些，電視就切到遊戲畫面
  art: '<rect class="ln" style="--l:260" x="12" y="14" width="66" height="64" rx="5"/><path class="ln a2" style="--l:110;--d:2" d="M29 46a16 16 0 1 0 32 0a16 16 0 1 0-32 0"/><circle class="f2 blink" cx="39" cy="42" r="2.6"/><circle class="f2 blink" style="--d:1" cx="51" cy="42" r="2.6"/><path class="ln a2" style="--l:30;--d:4" d="M38 52q7 6 14 0"/><g class="bob"><path d="M86 70l20-36 9 5-20 36-11 5z"/><path class="ac" d="M101 43l9 5"/></g><circle class="fc blink" cx="94" cy="16" r="3"/><circle class="fa blink" style="--d:3" cx="108" cy="24" r="2.4"/>',
  next() {
    const s = st();
    const p = stage(s);
    const wait = (label, tip) => ({ act: 'dgQ', label, disabled: true, tip });
    if (p === 'idle') return { act: 'dgStart', label: '開始念題' };
    if (p === 'end') return { act: 'dgStart', label: '再一局' };
    if (p === 'cd') return wait('準備', '準備紙筆');
    if (p === 'read') return wait('念題中', '聽題目，畫在紙上');
    if (p === 'ask') return wait('念題中', '念完就能搶答');
    if (p === 'qcd') return wait('倒數中', '倒數完就能搶答');
    if (p === 'buzz') return { act: 'dgReveal', label: '公布答案', hold: unanswered(s), tip: buzzTip(s) };
    const n = p === 'drawn' ? 0 : s.qi + 1;
    return n < QN ? { act: 'dgQ', label: `出第 ${n + 1} 題` } : { act: 'dgEnd', label: '公布全部答案' };
  },
  idle() {
    return ['idle', 'end'].includes(stage(st()));
  },
  // 這一題答對的人；他的隊由加分面板自己找
  result() {
    const s = st();
    const j = judge(s, s.qi);
    return j.done ? { key: qKey(s), p: j.win ? [j.win.p] : [] } : null;
  },
  setup() {
    const gap = S.drafts.dgGap || (GAPS[(st().gap || 0) / 1000] ? String(st().gap / 1000) : '2');
    return `<p class="sub">每個間隔</p><div class="seg">${Object.entries(GAPS)
      .map(
        ([k, t]) => `<button class="btn sm" data-act="dgGap" data-d="${k}" aria-pressed="${gap === k}">${t}</button>`,
      )
      .join('')}</div>`;
  },
  more() {
    return APPS.dg.idle() ? '' : `<div class="acts">${askBtn('dgStop', '這局不算', '確定不算')}</div>`;
  },
  host() {
    const s = st();
    const p = stage(s);
    let h = soundTip();
    if (p === 'idle' || p === 'end') return h + tvTip() + (p === 'end' ? allList(s) : '');
    let look = '';
    if (p === 'cd' || p === 'read')
      h += `<p class="stp-tg">${
        p === 'cd' ? '準備' : `念到第 <b class="dg-k">${curK(s) + 1}</b> / ${COUNT} 個`
      }</p>${dots(s)}`;
    else if (p === 'drawn') h += '<p class="stp-tg">畫完了</p>';
    else {
      const j = judge(s, s.qi);
      const open = peek === qKey(s);
      h += `<p class="stp-tg">${qHead(s)}</p><p class="dg-q">${esc(qText(s, j.q))}</p>`;
      if (p === 'ask' || p === 'qcd') h += `<p class="turn">${p === 'ask' ? '念題中' : `倒數 ${big(s)}`}</p>`;
      if (p === 'buzz' && !j.list.length) h += '<p class="turn">等人搶答</p>';
      h += resultHtml(s, s.qi);
      if (p !== 'done' && canPeek()) {
        if (open) h += ansHtml(s, j.q);
        look = `<button class="btn" data-act="dgPeek">${open ? '藏起答案' : '看答案'}</button>`;
      }
    }
    return `${h}<div class="acts">${look}${askBtn('dgStop', '這局不算', '確定不算')}</div>`;
  },
  phone() {
    const s = st();
    const p = stage(s);
    const host = hostPlays();
    const tip = host ? soundTip() : '';
    if (p === 'idle')
      return `${tip}${host ? tvTip() : ''}<p class="soft" style="margin-top:var(--space-md)">${
        host ? '準備紙筆，按「開始念題」' : '等主持人開始。'
      }</p>`;
    if (p === 'cd') return `${tip}<p class="stp-tg">準備紙筆</p><p class="stp-n dg-live">${big(s)}</p>`;
    if (p === 'read')
      return `${tip}<p class="stp-tg">畫第 <b class="dg-k">${curK(s) + 1}</b> 個</p>${dots(
        s,
      )}<p class="soft" style="text-align:center;margin-top:var(--space-sm)">聽${info().tv ? '電視' : host ? '你的手機' : '主持人的手機'}念，畫在紙上</p>`;
    if (p === 'drawn')
      return `${tip}<p class="stp-tg">畫完了！</p><p class="soft" style="text-align:center">${
        host ? '按「出第 1 題」' : '等主持人出題'
      }</p>`;
    if (p === 'end') return `<p class="stp-tg">全部答案</p>${allList(s)}`;
    return `${tip}<p class="stp-tg">${qHead(s)}</p><p class="dg-q">${esc(qText(s, qs(s)[s.qi]))}</p>${buzzArea(
      s,
    )}${resultHtml(s, s.qi)}`;
  },
  tv() {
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
      else if (p === 'buzz') sub = j.now ? `${fullName(j.now)} 搶到了！作答中` : '搶答！';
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
  },
  sound() {},
};

const allList = (s) =>
  `<ol class="dg-all">${seq(s)
    .map((_, k) => `<li><b>${k + 1}</b>${esc(nameAt(s, k))}</li>`)
    .join('')}</ol>`;

// 聲音：倒數、開始搶答、有人搶到、答對答錯。跟著階段走，切到一半才進來的不補播
let heard = null;
function listen(s, p) {
  const j = s.qi !== undefined && s.qi !== null ? judge(s, s.qi) : null;
  const now = {
    p,
    big: big(s),
    n: j ? j.list.length : 0,
    win: j && j.win ? j.win.u : '',
    wrong: j ? j.list.filter((r) => r.ok === false).length : 0,
  };
  const was = heard;
  heard = now;
  if (!was || (role() === 'tv' && !$focus.querySelector('.fc-dg'))) return;
  if ((p === 'cd' || p === 'qcd') && now.big !== was.big) Sfx.play('tap');
  if (p === 'buzz' && was.p !== 'buzz') Sfx.play('bell');
  if (now.n > was.n && was.p === p) Sfx.play('ding', 0.7);
  if (now.win && now.win !== was.win) Sfx.play('fanfare');
  else if (now.wrong > was.wrong && was.p === p) Sfx.play('fail');
  if (p === 'end' && was.p !== 'end') Sfx.play('sparkle');
}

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
  listen(s, p);
  speakTick(s);
  document.querySelectorAll('#app .dg-live').forEach((el) => {
    const v = big(s);
    if (el.textContent !== v) el.textContent = v;
  });
  // 正在打答案，題目卻結束或換了：打字中不重畫，所以先離開輸入框，沒送出的字也不留到下一題
  const inp = $('f-dg');
  if (inp && !(p === 'buzz' && (judge(s, s.qi).now || {}).u === S.uid)) {
    S.drafts.dgAns = '';
    inp.blur();
    refresh();
  }
  const sk = p + (p === 'read' ? curK(s) : '') + (p === 'qcd' || p === 'cd' ? big(s) : '');
  if (sk !== lastSk) {
    lastSk = sk;
    if (S.tab === 'game') refresh();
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
  const p = stage(s);
  const i = p === 'drawn' ? 0 : s.qi + 1;
  if (!['drawn', 'done'].includes(p) || i >= QN) return false;
  return write({ 'play/dg/qi': i, 'play/dg/qt': sNow() });
};

APP_ACT.dgReveal = () => {
  const s = st();
  if (stage(s) !== 'buzz') return false;
  return write({ [`play/dg/rv/${s.qi}`]: true });
};

APP_ACT.dgEnd = () => write({ 'play/dg/end': true });
APP_ACT.dgPeek = () => {
  if (!canPeek()) return false;
  const k = qKey(st());
  peek = peek === k ? '' : k;
  return true;
};
APP_ACT.dgBuzz = () => false;
sure.dgStop = () => write({ 'play/dg': null }, '已取消');

// 按下去那一刻就算（用伺服器時間排先後）
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-act=dgBuzz]');
  if (!b || b.disabled) return;
  const s = st();
  const pid = myPid();
  if (stage(s) !== 'buzz' || whyNot() || mineBuzz(s)) return;
  if (judge(s, s.qi).list.some((r) => r.side === sideOf(pid))) return; // 同隊已經有人搶到
  e.preventDefault();
  b.disabled = true;
  b.textContent = '搶了！';
  write({ [`play/dg/buzz/${s.qi}/${S.uid}`]: { p: pid, at: serverTimestamp() } });
});

APP_FORM.dgAns = async () => {
  const s = st();
  const a = (S.drafts.dgAns || '').trim().slice(0, 20);
  if (!a) {
    toast('先打答案');
    return false;
  }
  const { now } = judge(s, s.qi);
  if (stage(s) !== 'buzz' || !now || now.u !== S.uid) {
    // 打字時畫面不會更新，送出時可能已經公布了
    S.drafts.dgAns = '';
    toast('這題已經結束');
    return true;
  }
  if (await write({ [`play/dg/ans/${s.qi}/${S.uid}`]: { p: myPid(), a } })) S.drafts.dgAns = '';
  return true;
};
