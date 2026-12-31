// 版面量測：分數好幾位、名字很長、禮物很多時不超出畫面、不斷行、每一份都看得到（ISSUES.md UI-07、UI-11）
const { ROOM, seed, openHost, openPlayer, openTv } = require('../room-setup.cjs');

const TV = [
  [1920, 1080],
  [1280, 720],
];
const PHONE = [
  [375, 667],
  [320, 568],
  [667, 375],
];
const NAMES =
  '超級無敵長的名字啊啊 Christophe 園長大人駕到囉各位 WWWWWWWWWW 小安 阿寶寶寶寶寶寶寶寶寶 凱西 Alexandria 歐陽菲菲菲菲菲菲菲菲 David 紫綾姊姊姊姊姊姊姊姊 老大寶老大寶老大寶大 耳朵 ALEXANDRIA 梁弟 黃'.split(
    ' ',
  );
const TEAMS = ['超級無敵紅色戰隊讚讚', 'WWWWWWWWWW', 'ALEXANDRIA', '黃色小鴨鴨隊伍讚讚讚'];
const LONG = '這是一個非常溫暖的禮物抱著它睡覺會很幸福'.repeat(3);
const each = (l, fn) => Object.fromEntries(l.map(fn));

module.exports = async (w) => {
  const at = w.time;
  seed(w, {
    players: each(NAMES, (n, i) => [
      'p' + (i + 1),
      { n, o: i + 1, team: 't' + (i % 4), ...(i < 8 && { av: 'lin' }), ...(i === 7 && { by: 'ann' }) },
    ]),
    teams: each(TEAMS, (n, i) => ['t' + i, { n, o: i, cap: 'p' + (i + 1) }]),
    log: {
      ...each(NAMES, (n, i) => ['l' + i, { to: 'p' + (i + 1), k: 'p', d: ((i % 5) - 1) * 1350, at: at + i }]),
      ...each(TEAMS, (n, i) => ['m' + i, { to: 't' + i, k: 't', d: [1250, -9999, 9999, 9000][i], at: at + 50 + i }]),
    },
  });
  const room = w.db.data.rooms[ROOM];
  room.info.gift = true;
  const host = await openHost(w);
  const tv = await openTv(w);
  const ann = await openPlayer(w, 'ann');
  // 測試載不到像素字；真的 Silkscreen 一個數字 0.88 字寬，比備用字寬很多，補成一樣寬
  for (const d of w.devices)
    await d.page.addStyleTag({ content: '.score,.sc{ letter-spacing:calc(.88em - 1ch) !important; }' });

  const bad = [];
  const look = async (d, label, sizes, fn, arg) => {
    const old = d.page.viewportSize();
    for (const [width, height] of sizes) {
      await d.page.setViewportSize({ width, height });
      await d.page.waitForTimeout(60); // 等瀏覽器真的送出 resize
      await w.tick(700);
      (await d.page.evaluate(fn, arg)).forEach((x) => bad.push(`${label} ${d.name} ${width}x${height}：${x}`));
    }
    await d.page.setViewportSize(old);
  };
  // 字都在 inside 裡面、在畫面裡；nowrap 的只有一行，至少看得到 min 個字寬
  const fit = ({ texts, inside, one, tall }) => {
    const out = document.documentElement.scrollWidth > innerWidth ? ['左右要捲'] : [];
    const seen = (e) => e.checkVisibility();
    const rect = (e) => {
      if (e.matches('.dr-chip')) return e.getBoundingClientRect(); // 裡面的名字會用 … 收尾
      const r = document.createRange();
      r.selectNodeContents(e);
      return r.getBoundingClientRect();
    };
    const list = [...document.querySelectorAll(texts)].filter(seen);
    if (!list.length) out.push('沒有 ' + texts);
    for (const e of list) {
      const r = rect(e);
      const b = e.closest(inside).getBoundingClientRect();
      if (r.left < b.left - 1 || r.right > Math.min(b.right, innerWidth) + 1)
        out.push(`「${e.textContent}」${Math.round(r.left)}–${Math.round(r.right)}，框到 ${Math.round(b.right)}`);
    }
    for (const e of [...document.querySelectorAll(one || '#none')].filter(seen)) {
      const size = parseFloat(getComputedStyle(e).fontSize);
      if (e.getBoundingClientRect().height > size * 2.2) out.push(`「${e.textContent}」斷成好幾行`);
      if (size < 12) out.push(`「${e.textContent}」字太小 ${size}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth < size * 2.5) out.push(`「${e.textContent}」幾乎看不到`);
    }
    const page = document.querySelector('.fc-page');
    if (tall && page.scrollHeight > page.clientHeight + 1)
      out.push(`內容 ${page.scrollHeight} 高過 ${page.clientHeight}`);
    return out.slice(0, 5);
  };
  const cast = (f) => w.edit(() => (room.focus = { t: w.time, x: '', pull: true, ...f }));

  // 計分榜：四、五位數和負分
  await cast({ p: 'board' });
  const board = { texts: '.fb-team .score,.fb-list .sc', inside: '.fb-team,.fb-list li', one: '.fb .cut' };
  for (const theme of ['', 'black', 'bright', 'amber', 'cyan', 'neon']) {
    await w.edit(() => (room.info.theme = theme));
    await look(tv, '計分榜 ' + theme, TV, fit, { ...board, tall: true });
  }
  await look(ann, '計分榜', PHONE, fit, board);
  await w.snap('計分榜');
  await w.edit(() => delete room.focus);
  for (const d of [ann, host]) {
    await d.tap('[data-tab=score]');
    await look(d, '計分榜分頁', PHONE, fit, {
      texts: '.tcard .score,.board .score',
      inside: '.tcard,.line',
      one: '.board .name > :not(.px,.shape,.crown)',
    });
  }
  // 名字包在哪裡都一樣：一行的高度不能被名字撐高
  await look(ann, '名字', PHONE, () =>
    [...document.querySelectorAll('.board .name')]
      .filter((e) => e.getBoundingClientRect().height > 50)
      .map((e) => `「${e.textContent}」斷行，高 ${Math.round(e.getBoundingClientRect().height)}`),
  );

  // 隨機分隊：從開始到演完，字和隊伍都在框裡
  const ids = Object.keys(room.players);
  await w.edit(() => {
    room.show = { draw: { order: ids.join(), to: ids.map((k) => room.players[k].team).join(), t: w.time } };
    room.focus = { p: 'draw', t: w.time, x: '', pull: true };
  });
  await w.tick(5000);
  const draw = {
    texts: '.dr-now > span,.dr-side h3,.dr-side .dr-chip',
    inside: '.dr-side,.dr-now',
    one: '.dr-side :is(b,.cut)',
  };
  await look(tv, '點名', TV, fit, { ...draw, tall: true });
  await w.tick(30000);
  await look(tv, '分好了', TV, fit, { ...draw, tall: true });
  await look(ann, '分好了', PHONE, fit, draw);
  const sides = await tv.page.evaluate(() => document.querySelectorAll('.dr-side .dr-chip').length);
  if (sides !== NAMES.length) bad.push(`分好了只有 ${sides} 個人`);
  await w.snap('分好了');

  // 交換禮物：電視放得下或輪播，手機可以捲；一份都不能少
  const gift = (n, text) =>
    w.edit(() => {
      room.gifts = each(ids.slice(0, n), (id) => [id, text]);
      room.show = {
        gift: { open: true, order: ids.slice(0, n).join(), names: each(ids.slice(0, n), (x) => [x, true]) },
      };
      room.focus = { p: 'gift', t: w.time, x: '', pull: true };
    });
  // 現在整份看得到的是第幾份；scroll 是捲得到的也算
  const nums = (scroll) => {
    const box = document.querySelector('.fg-list');
    const b = box.getBoundingClientRect();
    const can = scroll && /auto|scroll/.test(getComputedStyle(box).overflowY);
    return [...box.children]
      .filter((li) => {
        const r = li.getBoundingClientRect();
        const top = r.top + (can ? box.scrollTop : 0);
        const end = can ? box.scrollHeight + b.top : b.bottom;
        return li.checkVisibility() && top >= b.top - 1 && r.bottom + (can ? box.scrollTop : 0) <= end + 1;
      })
      .map((li) => +li.querySelector('b').textContent);
  };
  for (const [n, text] of [
    [3, '會發光的小東西很療癒喔'],
    [13, '會發光的小東西很療癒喔真的'],
    [16, LONG.slice(0, 60)],
  ]) {
    await gift(n, text);
    for (const [d, sizes] of [
      [tv, TV],
      [ann, PHONE],
    ])
      for (const [width, height] of sizes) {
        await d.page.setViewportSize({ width, height });
        await d.page.waitForTimeout(60);
        const got = new Set();
        for (let i = 0; i < (d === tv ? 5 : 1); i++) {
          await w.tick(300);
          (await d.page.evaluate(nums, d !== tv)).forEach((x) => got.add(x));
          if (d === tv) await w.tick(8000, true);
        }
        const size = await d.page.evaluate(() =>
          parseFloat(getComputedStyle(document.querySelector('.fg-list')).fontSize),
        );
        if (got.size !== n) bad.push(`禮物 ${n} 份 ${d.name} ${width}x${height}：只看得到第 ${[...got].join('、')} 份`);
        if (size < (d === tv ? height / 40 : 16)) bad.push(`禮物 ${n} 份 ${d.name} ${width}x${height}：字太小 ${size}`);
      }
  }
  await w.snap('禮物');
  // 揭曉的那一份在別頁：馬上翻過去
  const last = ids[15];
  const shows = () => tv.page.evaluate(() => document.querySelector('.fg-list li:last-child').checkVisibility());
  await w.edit(() => delete room.show.gift.names[last]);
  if (await shows()) await w.tick(8000, true);
  if (await shows()) bad.push('16 份長句子沒有分頁');
  await w.edit(() => (room.show.gift.names[last] = true));
  if (!(await shows())) bad.push('揭曉的那一份沒有馬上看到');

  if (bad.length) throw new Error('版面不對：\n      ' + bad.join('\n      '));
};
