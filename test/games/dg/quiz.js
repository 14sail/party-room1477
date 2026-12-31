// 我畫我猜的題庫、抽題、判答。不碰畫面與資料庫，tools/regress.cjs 會直接拿來測；改判答規則要同時改 ISSUES.md 附錄的測試表。
import { shuffle } from '../../shared/util.js';

// 好畫的東西；後面是也算對的說法。GROUPS 是長得像的一組（一局抽 2–3 組湊 8–12 個，同組不排隔壁），SINGLES 補滿 16 個
const GROUPS = [
  '電視,遙控器|遙控,平板|平板電腦,手機|電話,電腦|筆電,書|書本',
  '籃球,溜溜球|悠悠球,鼓|打鼓|爵士鼓,足球,時鐘|鐘|鬧鐘',
  '鉛筆|筆,牙刷,筷子,湯匙,掃把|掃帚,魚竿|釣竿',
  '山,帳篷,聖誕樹,飯糰,披薩|比薩,火山',
  '棒棒糖,氣球,麥克風,蘑菇|香菇,球拍,放大鏡',
  '汽車|車子,公車,腳踏車|自行車|單車,機車|摩托車,火車',
  '太陽,月亮,星星,雲|雲朵,彩虹,閃電',
  '杯子|馬克杯,咖啡,珍珠奶茶|珍奶|奶茶,水桶,垃圾桶,蠟燭',
  '魚,鯨魚,章魚,螃蟹,烏龜',
  '貓|貓咪,狗|狗狗,兔子,老鼠,豬,熊',
  '鳥|小鳥,蝴蝶,蜜蜂,飛機,天使',
  '蘋果|苹果,橘子|柳丁,櫻桃,檸檬,西瓜',
  '帽子,襪子,手套,鞋子,裙子,褲子',
];

const SINGLES =
  '香蕉,葡萄,草莓,鳳梨|菠蘿|旺來,蛋糕,冰淇淋|冰激凌|霜淇淋,甜甜圈,漢堡,熱狗,薯條,便當,壽司,雞腿,荷包蛋|煎蛋,茶壺,叉子,碗,鍋子|鍋,' +
  '牛|乳牛,羊|綿羊|山羊,馬,雞|公雞|母雞,鴨子|鴨,蛇,青蛙,蝸牛,企鵝,長頸鹿,大象,猴子,獅子,恐龍,' +
  '雨傘|傘,雪人,樹|樹木,花|花朵,仙人掌,葉子,房子|房屋,城堡,燈塔,橋,船|帆船,火箭,熱氣球,營火|火堆,睡袋,望遠鏡,地圖,船錨|錨,' +
  '眼鏡,衣服|上衣,領帶,戒指,手錶,包包|背包,鑰匙,鎖|鎖頭,剪刀,信封|信,禮物|禮物盒,風箏,相機|照相機,燈泡,吉他,鋼琴,喇叭|音響,' +
  '椅子,桌子,床,門,窗戶|窗,馬桶,梳子,鏡子,棒球,啞鈴,獎盃,王冠|皇冠,愛心|心,骷髏|骷髏頭,鬼|幽靈,外星人,機器人,南瓜';
export const BANK = []; // 每一格是 [名字, 也算對的說法…]
export const GRP = []; // 屬於哪一組長得像的，-1＝單題
GROUPS.forEach((g, gi) =>
  g.split(',').forEach((s) => {
    BANK.push(s.split('|'));
    GRP.push(gi);
  }),
);

SINGLES.split(',').forEach((s) => {
  BANK.push(s.split('|'));
  GRP.push(-1);
});

const WORDS = BANK.map((b) => b.map((w) => w.toLowerCase()));
export const N = BANK.length;
export const COUNT = 16; // 一局畫幾個

// 數字念成中文
export const cn = (n) => {
  const d = '零一二三四五六七八九';
  return n < 10
    ? d[n]
    : n === 10
      ? '十'
      : n < 20
        ? `十${d[n - 10]}`
        : `${d[Math.floor(n / 10)]}十${n % 10 ? d[n % 10] : ''}`;
};

// 這一局的題目順序（資料庫存的是位移過的號碼，直接看也猜不到）
export const seq = (s) =>
  String(s.seq || '')
    .split(',')
    .filter(Boolean)
    .map((v) => (Number(v) - (s.o || 0) + N * 10) % N);

export const nameAt = (s, k) => {
  const b = BANK[seq(s)[k]];
  return b ? b[0] : '?';
};

export const qs = (s) =>
  String(s.q || '')
    .split(',')
    .filter(Boolean)
    .map((x) => ({ ty: x[0], k: Number(x.slice(1)) }));
export const qText = (s, q) => (q.ty === 'n' ? `「${nameAt(s, q.k)}」是第幾個？` : `第 ${q.k + 1} 個畫的是什麼？`);
export const qAns = (s, q) => (q.ty === 'n' ? `第 ${q.k + 1} 個` : nameAt(s, q.k));

const norm = (t) =>
  String(t || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s，。、！？!?,.「」『』"'（）()~～\-]/g, '');

function toNum(t) {
  t = norm(t)
    .replace(/^第/, '')
    .replace(/[個个號号格]$/, '')
    .replace(/兩/g, '二');
  if (/^\d+$/.test(t)) return Number(t);
  const d = '零一二三四五六七八九';
  let m;
  if (/^[一二三四五六七八九]$/.test(t)) return d.indexOf(t);
  if ((m = t.match(/^([二三四五六七八九]?)十([一二三四五六七八九]?)$/)))
    return (m[1] ? d.indexOf(m[1]) : 1) * 10 + (m[2] ? d.indexOf(m[2]) : 0);
  return NaN;
}

// 前面的數量和大小不算：一隻貓、小狗
const bare = (x) =>
  x.replace(
    /^(?:(?:\d+|[一二兩三四五六七八九十]+)[隻只個个顆粒枝支條头匹尾座棵朵把本張面艘輛台臺口根塊頂盞封杯扇道片位])?[大小]?/,
    '',
  );

// 答案對不對
export function right(s, q, a) {
  if (q.ty === 'n') return toNum(a) === q.k + 1;
  const x = norm(a);
  if (!x) return false;
  const id = seq(s)[q.k];
  const own = (WORDS[id] || []).map(norm);
  if (own.includes(x) || own.includes(bare(x))) return true;
  return own.some(
    (w) =>
      w.length > 1 && // 單字只看包含會把貓頭鷹當成貓
      x.includes(w) &&
      !WORDS.some(
        (ws, j) =>
          j !== id &&
          ws.some((v) => {
            v = norm(v);
            return v.length >= w.length && !own.includes(v) && x.includes(v);
          }),
      ),
  );
}

// 一局 16 個：抽 2 組各 4 個或 3 組各 3–4 個（共 8–12 個長得像的），其餘用單題補；排順序時同組不排隔壁
export function dgPick() {
  const ng = Math.random() < 0.5 ? 2 : 3;
  const items = [];
  shuffle(GROUPS.map((_, g) => g))
    .slice(0, ng)
    .forEach((g) => {
      const per = ng === 2 ? 4 : 3 + (Math.random() < 0.5 ? 1 : 0);
      shuffle(BANK.map((_, i) => i).filter((i) => GRP[i] === g))
        .slice(0, per)
        .forEach((i) => items.push(i));
    });
  shuffle(BANK.map((_, i) => i).filter((i) => GRP[i] < 0))
    .slice(0, COUNT - items.length)
    .forEach((i) => items.push(i));
  for (let n = 0; n < 50; n++) {
    const left = shuffle(items);
    const out = [];
    while (left.length) {
      const prev = out.length ? GRP[out[out.length - 1]] : -2;
      const cnt = {};
      left.forEach((i) => {
        if (GRP[i] >= 0) cnt[GRP[i]] = (cnt[GRP[i]] || 0) + 1;
      });
      let ok = left.filter((i) => GRP[i] < 0 || GRP[i] !== prev);
      const mx = Math.max(0, ...Object.values(cnt));
      if (mx * 2 >= left.length) {
        const hot = ok.filter((i) => GRP[i] >= 0 && cnt[GRP[i]] === mx);
        if (hot.length) ok = hot;
      }
      if (!ok.length) break;
      const i = ok[Math.floor(Math.random() * ok.length)];
      out.push(i);
      left.splice(left.indexOf(i), 1);
    }
    if (out.length === items.length) return out;
  }
  return shuffle(items);
}
