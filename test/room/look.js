// 隊伍顏色與形狀、像素形象、遊戲小圖。
import { APPS } from './catalog.js';
import { ASSETS, esc, fit } from '../shared/util.js';
import { CHARS, charImg } from '../shared/chars.js';
import { nameOf, player, rankedTeams, team } from './data.js';

const SHAPES = [
  '<circle cx="12" cy="12" r="9"/>',
  '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/>',
  '<path d="M12 3 22 20H2z"/>',
  '<path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"/>',
];

export const shape = (o) => `<svg class="shape" viewBox="0 0 24 24" aria-hidden="true">${SHAPES[o % 4]}</svg>`;
export const TEAM_NAMES = ['紅隊', '藍隊', '綠隊', '黃隊'];
// 縮字用：最長的隊名幾個字寬、最長的分數幾位。各隊用同一個字級
export const longest = (l) => Math.max(1, ...l.map((x) => +fit(x)));
export const teamsFit = () => {
  const l = rankedTeams();
  return `--fit:${longest(l.map((t) => t.n))};--len:${Math.max(...l.map((t) => String(t.s).length))}`;
};
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

export const num = (s) => {
  const t = String(s || '')
    .normalize('NFKC')
    .trim()
    .replace(/^\+/, '');
  return /^-?\d+$/.test(t) ? Number(t) : NaN;
};

// 像素形象（Ninja Adventure，CC0，game-chars/px/）；真人角色在 shared/chars.js
export const AVS = [
  ['GreenNinja', '忍者'],
  ['NinjaMageOrange', '忍術師'],
  ['BlueSamurai', '武士'],
  ['CamouflageRed', '迷彩兵'],
  ['Cavegirl2', '穴居女孩'],
  ['DemonRed', '小惡魔'],
  ['EggBoy', '蛋寶寶'],
  ['FighterWhite', '格鬥家'],
  ['GoldKnight', '騎士'],
  ['LionYellow', '獅子'],
  ['MonkeyBoxerRed', '猴子拳擊手'],
  ['OldMan2', '老爺爺'],
  ['RobotGreen', '機器人'],
  ['SkeletonDemon', '骷髏'],
  ['SorcererBlack', '法師'],
  ['Tengu2', '天狗'],
  ['Villager', '村民'],
  ['Boy', '男孩'],
  ['Eskimo', '愛斯基摩人'],
  ['Flam', '火焰人'],
  ['GladiatorBlue', '角鬥士'],
  ['Greenman', '綠衣人'],
  ['Hunter', '獵人'],
  ['Inspector', '偵探'],
  ['MaskFrog', '青蛙面具'],
  ['Master', '師父'],
  ['Monk2', '和尚'],
  ['Noble', '貴族'],
  ['Princess', '公主'],
  ['Spirit', '幽靈'],
  ['Statue', '石像'],
  ['Vampire', '吸血鬼'],
  ['Woman', '女士'],
];

// 真人角色不管這間房有沒有勾都畫：取消勾選時，已經在用的人照樣顯示
export const avPic = (av, walk) => {
  const c = CHARS.find((x) => x[0] === av);
  if (c) return charImg(c[2], 'px cast');
  return !av || !AVS.some((a) => a[0] === av)
    ? ''
    : `<span class="px${walk ? ' walk' : ''}" style="background-image:url(${ASSETS}game-chars/px/${
        av
      }.png)" aria-hidden="true"></span>`;
};
export const avOf = (id) => avPic((player(id) || {}).av);

export const teamChip = (tid, extra) => {
  const t = team(tid);
  return t ? `<span class="chip tc${t.o}">${shape(t.o)}${esc(t.n)}${extra || ''}</span>` : '';
};

export const THEMES = [
  ['', '原本'],
  ['black', '純黑'],
  ['bright', '亮白'],
  ['amber', '暖黃'],
  ['cyan', '冰青'],
  ['neon', '霓虹'],
];

// 遊戲小圖（viewBox 120×90）：內建遊戲的圖在各自的 game.js（art），這裡只有實體遊戲用的
const ART = {
  ooxx: '<path class="dot" d="M26 12v66M46 12v66M6 34h60M6 56h60"/><circle class="lp a2" style="--l:38;--d:0" cx="16" cy="23" r="6"/><path class="lp ac" style="--l:24;--d:1" d="M31.5 18.5l9 9m0-9l-9 9"/><circle class="lp a2" style="--l:38;--d:2" cx="16" cy="45" r="6"/><path class="lp ac" style="--l:24;--d:3" d="M51.5 40.5l9 9m0-9l-9 9"/><circle class="lp a2" style="--l:38;--d:4" cx="16" cy="67" r="6"/><path class="lp aa" style="--l:64;--d:5" d="M16 13v64"/><g class="bob"><circle cx="98" cy="24" r="7"/><path d="M98 31v20M98 51l-9 14M98 51l10 12M98 38l-12 5M98 38l11-6"/><circle class="a2" cx="82" cy="45" r="5"/></g><path class="blink" d="M112 10l4-4M114 18h6M108 6V0"/><path class="dot" d="M74 84h40"/>',
  phys: `<circle class="a2 bob" cx="60" cy="40" r="14"/><path class="ac" d="M54 30q6 10 0 20M66 30q-6 10 0 20"/><path class="dot" d="M38 80h44"/>${[
    0, 1, 2, 3, 4,
  ]
    .map((i) => {
      const a = -Math.PI / 2 + (i - 2) * 0.55;
      return `<path class="blink" style="--d:${i}" d="M${(60 + 24 * Math.cos(a)).toFixed(1)} ${(
        40 +
        24 * Math.sin(a)
      ).toFixed(1)}L${(60 + 32 * Math.cos(a)).toFixed(1)} ${(40 + 32 * Math.sin(a)).toFixed(1)}"/>`;
    })
    .join(
      '',
    )}<circle class="fa blink" style="--d:2" cx="20" cy="62" r="3"/><circle class="fc blink" style="--d:4" cx="100" cy="62" r="3"/>`,
};

export const artOf = (it) => {
  const app = it && it.app ? APPS[it.app] : null;
  const art = app ? app.art : /OOXX|井字|圈圈叉叉/i.test((it && it.name) || '') ? ART.ooxx : ART.phys;
  return `<svg class="art" viewBox="0 0 120 90" aria-hidden="true">${art}</svg>`;
};

// 沒選形象的人，頭像用名字第一個字
export const face = (id) => avOf(id) || `<span class="av" aria-hidden="true">${esc([...nameOf(id)][0] || '?')}</span>`;

export const CROWN =
  '<svg class="crown" viewBox="0 0 24 24" fill="currentColor" aria-label="小隊長" role="img"><path d="M3 18h18l-1.6-10-4.9 4.4L12 5l-2.5 7.4L4.6 8z"/></svg>';
