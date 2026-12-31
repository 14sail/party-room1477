// 音效：放 game-sfx/ 的錄音。房間與比手畫腳共用，iPhone／iPad 的坑都在這裡處理（ISSUES.md AV-01～04）。
import { ASSETS, sleep } from './util.js';

// names  要先載入的音效檔名
// allowed()  這台現在可不可以出聲
// hello()  解鎖語音時念的那一句；沒有用語音的頁面不用給
export function createSound({ names, allowed = () => true, hello = null }) {
  let ctx = null;
  let started = false;
  let greeting = null; // 留住這一句，免得被回收而中斷
  const bufs = {};
  const loads = {}; // 每個音檔載好（或載不到）的時候
  const music = {}; // 正在循環播的配樂

  // iOS：語音一開口、來電或通知，網頁的音效通道就會被系統打斷（state 變 interrupted／suspended），之後不一定自己接回來。
  // 所以：播之前發現沒在跑就先 resume 再播；語音念完也主動 resume；通道狀態一變就試著接回去。
  const kick = () => {
    try {
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') return ctx.resume().catch(() => {});
    } catch (e) {}
    return Promise.resolve();
  };

  const load = (n) => {
    loads[n] = fetch(ASSETS + 'game-sfx/' + n + '.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => ctx.decodeAudioData(b))
      .then((d) => {
        bufs[n] = d;
      })
      .catch(() => {});
  };

  // 要在使用者「點一下」的當下呼叫，瀏覽器才准出聲
  async function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch (e) {}
        ctx = new AC();
        ctx.onstatechange = () => {
          if (ctx.state !== 'running' && ctx.state !== 'closed') setTimeout(kick, 300);
        };
      }
      kick(); // 先接上音效通道（不等它），再處理語音
      if (!started) {
        started = true;
        names.forEach(load);
      }
    } catch (e) {}
    // iOS：語音也要在點一下的當下真的念出一句（空字會被略過、不算數），之後計時器叫它念才會出聲；要在任何 await 之前做
    try {
      if (hello && !greeting && window.speechSynthesis) {
        greeting = new SpeechSynthesisUtterance(hello());
        greeting.lang = 'zh-TW';
        greeting.rate = 1.15;
        greeting.pitch = 1.4;
        greeting.onend = greeting.onerror = kick;
        speechSynthesis.speak(greeting);
      }
    } catch (e) {}
    try {
      if (ctx && ctx.state !== 'running') await Promise.race([kick(), sleep(400)]);
    } catch (e) {}
  }

  function start(n, vol, loop) {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = vol || 1;
    s.buffer = bufs[n];
    s.loop = !!loop;
    s.connect(g);
    g.connect(ctx.destination);
    s.start();
    return { s, g };
  }

  function play(n, vol) {
    if (!allowed() || !ctx || !bufs[n]) return;
    if (ctx.state === 'running') return start(n, vol);
    const at = Date.now(); // 被打斷了：先接回去再播；接回來太晚（超過 0.8 秒）就不補播，免得音效跟畫面對不上
    kick().then(() => {
      if (ctx.state === 'running' && Date.now() - at < 800) start(n, vol);
    });
  }

  // 配樂：循環播到 stop()。等音檔載好、通道接回來才開始，晚一點也沒關係
  function loop(n, vol) {
    stop(n);
    if (!allowed() || !ctx) return;
    const mine = (music[n] = {});
    Promise.all([loads[n], kick()]).then(() => {
      if (music[n] === mine && allowed() && bufs[n] && ctx.state === 'running')
        Object.assign(mine, start(n, vol, true));
    });
  }

  // 淡出停掉；還沒開始播的就不播了
  function stop(n) {
    const { s, g } = music[n] || {};
    delete music[n];
    if (!s) return;
    try {
      const t = ctx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.8);
      s.stop(t + 0.8);
    } catch (e) {}
  }

  return { unlock, play, loop, stop, kick, ready: (n) => loads[n] };
}
