// 遊戲登記處，與現在這個遊戲的資料。
import { $focus } from './page.js';
import { S } from './state.js';
import {
  cur,
  fc,
  hasTeams,
  hostPlays,
  info,
  myPid,
  nameOf,
  player,
  plays,
  team,
  teamName,
  teamOf,
  teams,
} from './data.js';
import { MODES } from '../games/list.js';

export const KIND = { phone: '手機', aid: '附畫面', phys: '實體' };
export const kindOf = (g) => (g.app ? (APPS[g.app] && APPS[g.app].phone ? 'phone' : 'aid') : 'phys');
// 每個遊戲的 game.js 把自己登記進來（APPS.<代號> = {…}）：
//   ...about      名稱、玩法說明、對陣方式（同資料夾的 info.js）
//   help          主持人按「?」看的步驟（寫在 info.js）：3 到 4 行、每行 12 個字內
//   next()        主持人的下一步：{ act, label, d?, disabled?, hold?, tip?, alt? }，alt 是旁邊的第二顆（例如 Pass）；沒有下一步回 null
//                 hold：按了會結束這一輪、而這支手機的玩家還能作答卻還沒作答時，給一句「你還沒按，確定？」；
//                 下場玩的主持人就要按兩下。其他時候給空的
//                 tip：問號第一行要說的話（12 個字內），不給就說「現在按「<label>」」。現在按了會太早結束、
//                 跳錯誤，或不能按（disabled）的時候都要給，例如「等大家按完，再揭曉」
//   idle()        還沒開始或已經出結果：可以改設定。開始後設定會收起來
//   setup()       開始前的設定（範圍、題庫…）
//   setupStays    出結果後設定也留在頁面上（true）：每一局都要重選的，例如四子棋選誰對誰
//   host()        只主持的人面板中間那塊：狀態、名單、少用的按鈕（下一步和設定不用畫）
//   must()        下場玩的主持人一定要填的東西（例如克數），接在設定下面；沒有就不用寫
//   more()        下場玩的主持人少用的操作（這局不算、換手機…），放在「更多」；不能有答案
//   result()      有結果時回 { key, p: [玩家], t: [隊伍], word?, tip?, round? }：加分先幫主持人選好贏的人。
//                 key 每個結果不同、同一個結果永遠一樣（不要用公布時間），不能有 . # $ [ ] /；
//                 round 是 key 開頭那段「哪一局」，同一局改了數字才知道前面加過分；
//                 word 接在名字後面，不寫就是「贏」；tip 是問號在還沒加分時說的話
//   phone()       玩家手機上的操作；沒有就只看說明。下場玩的主持人也看這個，「等主持人…」要換成該按哪顆，
//                 一定要選的（選誰推、用誰的手機）也直接放這裡（hostPlays()）
//   watch()       附畫面的實體遊戲：玩家手機上看的狀態（可以沒有）。下場玩的主持人同上
//   screen        沒電視時要借一支手機當電視（true）；onScreen(on) 那支手機點了開始（true）或重新整理後又在等人點（false）時做的事
//   tv()          投影的骨架；update() 投影跟著資料更新；sound() 切到投影時放的聲音
//   art           小圖，viewBox 120×90
//   go            按了哪些按鈕算「開始」，電視就切到遊戲畫面
//   keep          重開一局也要留著的欄位（主持人自己設的）
//   onRoom()      房間資料每次更新都要做的事，不管現在玩哪個遊戲
export const APPS = {};

export function itemOf(k) {
  if (!k) return null;
  if (k.startsWith('a:')) {
    const a = APPS[k.slice(2)];
    return a ? { key: k, app: k.slice(2), name: a.name, lines: a.lines, sizes: '', modes: a.modes } : null;
  }
  const g = S.lib[k.slice(2)];
  return g
    ? {
        key: k,
        app: '',
        name: g.name,
        lines: (g.lines || '').split('\n').filter(Boolean),
        sizes: g.sizes || '',
        modes: String(g.modes || 'all')
          .split(',')
          .filter((m) => MODES[m]),
      }
    : null;
}

// 資料庫裡的清單 → 遊戲 id 的陣列（Firebase 有時給物件、有時給有空格的陣列）
export const lineupIds = (v) => Object.values(v || {}).filter(Boolean);
export const lineup = () => lineupIds(S.room && S.room.lineup).filter(itemOf);

export const curItem = () => {
  const c = cur();
  return c ? itemOf(c.g) : null;
};

// 主持人幫每個遊戲選的設定，存在 show/set/<遊戲>，下次開同一個遊戲沿用：
//   mode 怎麼玩、by 誰能按（cap＝只讓小隊長）、to 計分給誰（p 個人、t 隊伍）
const setOf = (k) => (((S.room && S.room.show) || {}).set || {})[k] || {};
export const curSet = () => (cur() ? setOf(cur().g) : {});

// 現在能選的玩法：沒分隊就沒有隊伍玩法
export const modesNow = (it = curItem()) =>
  it ? it.modes.filter((m) => hasTeams() || (m !== 'team' && m !== 'all')) : [];
export const needTeams = () => !!curApp() && !modesNow().length; // 自己新增的實體遊戲只是計分，不擋
export const curMode = () => {
  const ok = modesNow();
  const m = curSet().mode;
  return ok.includes(m) ? m : ok[0] || (curItem() ? curItem().modes[0] : '');
};
export const teamPlay = () => hasTeams() && ['team', 'all'].includes(curMode());

// 誰能按：要玩家用手機、隊伍玩、每隊的小隊長都用手機進來了，才能只讓小隊長按
export const canCap = () =>
  !!(curApp() && curApp().phone) &&
  teamPlay() &&
  teams().every((t) => (player(t.cap) || {}).by && teamOf(t.cap) === t.id);
export const capOnly = () => canCap() && curSet().by === 'cap';
export const curTo = () => (!hasTeams() ? 'p' : (cur() ? curSet().to : S.scoreTo) || (teamPlay() ? 't' : 'p'));

// 這個人代表哪一邊：隊伍玩是他的隊，個人玩是他自己（一人一隊）。沒有分到隊的人是空字串
export const sideOf = (pid) => (teamPlay() ? teamOf(pid) : player(pid) ? pid : '');
export const sideName = (id) => teamName(id) || nameOf(id);
// 這支手機現在能不能按；不能的話 whyNot 說原因
export const whyNot = () => {
  const me = myPid();
  if (!me) return '先選名字才能玩';
  if (!teamPlay()) return '';
  const t = team(teamOf(me));
  if (!t) return hostPlays() ? '你還沒有隊伍，到「設定」分隊' : '你還沒有隊伍，請主持人幫你分隊';
  return capOnly() && t.cap !== me ? `這一場由小隊長${nameOf(t.cap)}按` : '';
};

export const curApp = () => {
  const it = curItem();
  return it && it.app ? APPS[it.app] : null;
};

// 遊戲自己的按鈕、表單、輸入框，寫法跟 actions.js 一樣；名稱要加遊戲的縮寫，才不會撞到
export const APP_ACT = {};
export const APP_FORM = {};
export const APP_INPUT = {};

// 沒電視時被借來當電視的那支手機（裝置 uid）
export const screenUid = () => {
  const a = !info().tv && curApp();
  return (a && a.screen && (plays()[curItem().app] || {}).who) || '';
};
export const isScreen = () => !!S.uid && screenUid() === S.uid;

export const isGo = (k) => Object.values(APPS).some((a) => (a.go || []).includes(k));

// 清掉一個遊戲上一次的進度；主持人自己設的東西（keep）留著
export function clearPlay(id) {
  const keep = (APPS[id] || {}).keep;
  if (!keep) return { [`play/${id}`]: null };
  const w = {};
  Object.keys(plays()[id] || {})
    .filter((k) => !keep.includes(k))
    .forEach((k) => {
      w[`play/${id}/${k}`] = null;
    });
  return w;
}

// 每 ms 毫秒跑一次，只有正在玩這個遊戲時才跑；投影開著就順便更新投影
export function whilePlaying(id, ms, fn) {
  setInterval(() => {
    if (!S.room || S.phase !== 'in') return;
    const it = curItem();
    if (!it || it.app !== id) return;
    fn();
    if (!$focus.hidden && (isScreen() || (fc() && fc().p === 'game'))) APPS[id].update();
  }, ms);
}
