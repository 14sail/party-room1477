// 版面量測：小手機和橫放不用捲就按得到，長名字、人多時電視不切掉、不互相蓋住（ISSUES.md UI-07、UI-11、UI-12）
const { startGame } = require('../room-setup.cjs');

const SMALL = [
  [667, 375],
  [320, 568],
  [375, 553],
  [375, 629],
  [667, 331],
];
const TV = [
  [1920, 1080],
  [1280, 720],
];
const NAMES = '林寶寶 Christophe 園長 妹妹 小安 阿寶 凱西 Alexandria 歐陽菲菲 David 紫綾姊姊 老大寶 大耳朵寶'.split(
  ' ',
);
const LONG =
  '超級無敵長的名字啊啊 WWWWWWWWWW Christophe 園長大人駕到囉各位 阿寶寶寶寶寶寶寶寶寶 Alexandria 歐陽菲菲菲菲菲菲菲菲 Maximilian'.split(
    ' ',
  );
const TEAMS = ['超級無敵紅色戰隊讚讚', 'WWWWWWWWWW', '綠綠綠綠綠綠綠綠綠綠', '黃色小鴨鴨隊伍讚讚讚'];
const AV = ['GreenNinja', 'lin', 'EggBoy'];
const uidOf = (i) => ['ann', 'bob', 'host'][i] || 'u' + i;

// 每個人都有手機的房間；teams 是幾隊
const room = (names, teams = 0) => ({
  players: Object.fromEntries(
    names.map((n, i) => [
      'p' + (i + 1),
      { n, o: i + 1, by: uidOf(i), ...(AV[i] && { av: AV[i] }), ...(teams && { team: 't' + (i % teams) }) },
    ]),
  ),
  ...(teams && { teams: Object.fromEntries(TEAMS.slice(0, teams).map((n, i) => ['t' + i, { n, o: i }])) }),
});

module.exports = async (w) => {
  const bad = [];
  // 在每種大小量一次。fn 在頁面裡跑，回傳有問題的地方
  const look = async (d, label, sizes, fn, arg) => {
    const old = d.page.viewportSize();
    for (const [width, height] of sizes) {
      await d.page.setViewportSize({ width, height });
      await d.page.evaluate(() => scrollTo(0, 0));
      await w.tick(300);
      (await d.page.evaluate(fn, arg)).forEach((x) => bad.push(`${label} ${d.name} ${width}x${height}：${x}`));
      await w.snap(`${label} ${width}`);
    }
    await d.page.setViewportSize(old);
  };
  // 不用捲就整個看得到，也沒被主持列蓋住；可以按的至少 44px
  const fold = (list) => {
    const out = document.documentElement.scrollWidth > innerWidth ? ['左右要捲'] : [];
    const bar = document.querySelector('.host-bar');
    const nav = document.querySelector('#nav');
    const end = bar ? bar.getBoundingClientRect().top : innerHeight;
    for (const sel of list)
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r.top < nav.getBoundingClientRect().bottom - 1 || r.bottom > end + 1)
          out.push(`${sel} 在 ${Math.round(r.top)}–${Math.round(r.bottom)}，看得到的只到 ${Math.round(end)}`);
        // 直放 7 行排不到 44 寬，改成點整行都算
        if (el.tagName === 'BUTTON' && (r.height < 44 || (r.width < 44 && innerWidth > innerHeight)))
          out.push(`${sel} 只有 ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    if (!document.querySelector(list[0])) out.push('沒有 ' + list[0]);
    return out;
  };
  // 電視：字都在畫面裡、沒被自己的框切掉、列跟列不重疊、上面那一塊不蓋到下面
  const tv = ({ rows, stack, all }) => {
    const out = [];
    const page = document.querySelector('.fc-page');
    const box = (e) => e.getBoundingClientRect();
    const list = [...document.querySelectorAll(rows)];
    if (list.length < all) out.push(`只有 ${list.length} 列，應該有 ${all}`);
    for (const e of page.querySelectorAll('*')) {
      const r = box(e);
      if (
        r.width &&
        (r.left < -1 || r.right > innerWidth + 1 || r.top < box(page).top - 1 || r.bottom > box(page).bottom + 1)
      )
        out.push(
          `${e.className || e.tagName}「${e.textContent.slice(0, 12)}」出界 ${Math.round(r.left)}–${Math.round(r.right)}、${Math.round(r.top)}–${Math.round(r.bottom)}`,
        );
    }
    for (const li of list) {
      if (li.scrollWidth > li.clientWidth + 1)
        out.push(`「${li.textContent}」${li.scrollWidth} 寬過 ${li.clientWidth}`);
      const b = li.querySelector('b');
      if (parseFloat(getComputedStyle(b).fontSize) < innerHeight / 40) out.push(`「${li.textContent}」字太小`);
    }
    stack
      .map((s) => document.querySelector(s))
      .reduce((a, b) => {
        if (box(b).top < box(a).bottom - 1) out.push(`${b.className} 蓋到 ${a.className}`);
        return b;
      });
    return out.slice(0, 6);
  };
  const start = async (id, extra, opt) => {
    await w.close();
    w.devices = [];
    return startGame(w, id, extra, opt);
  };
  const next = async (g) => g.host.tap(g.room().hosts.host.play ? '.host-row .go' : '.next .go');
  const buzz = (g, id, q, n, more = {}) =>
    w.edit(() => {
      const m = g.play();
      m.buzz = {
        [q]: Object.fromEntries(
          Array.from({ length: n }, (_, i) => [uidOf(i), { p: 'p' + (i + 1), at: w.time - 900 + i }]),
        ),
      };
      Object.assign(m, more);
    });

  // 小手機、橫放：玩家和下場玩的主持人都不用捲
  const solo = { solo: true, plays: true };
  let g = await start('stop', {}, solo);
  await next(g);
  await w.tick(3300);
  for (const d of [g.ann, g.host]) await look(d, '停', SMALL, fold, ['.stp-btn', '#app .stp-tg', '#app .stp-n']);

  g = await start('dg', {}, solo);
  await next(g);
  await w.tick(60000, true);
  await w.tick(400);
  await next(g);
  await w.tick(7600);
  for (let i = 0; i < 5; i++) {
    for (const d of [g.ann, g.host]) await look(d, `搶答 ${i + 1}`, SMALL, fold, ['.stp-btn', '#app .dg-q']);
    if (i < 4) await w.edit(() => (g.play().qi = i + 1));
  }

  g = await start('c4', {}, solo);
  await g.host.choose('[data-draft=c4a]', 'p1');
  await g.host.choose('[data-draft=c4b]', 'p3');
  await next(g);
  const c4 = ['.c4', '.c4cols .btn', '#app .turn'];
  await look(g.ann, '四子棋', SMALL, fold, c4);
  await g.ann.act('c4Drop', { d: 3 });
  await look(g.host, '四子棋', SMALL.slice(0, 1), fold, c4);

  // 就你最會算：13 個人都想到了、名字都很長、4 隊
  for (const [label, names, teams] of [
    ['13 人', NAMES, 0],
    ['16 人', NAMES.concat(LONG.slice(0, 3)), 0],
    ['長名字', LONG, 0],
    ['4 隊', LONG, 4],
  ]) {
    g = await start('c24', room(names, teams), { solo: !teams });
    if (teams) await g.host.act('setMode', { id: 'team' });
    await next(g);
    await next(g);
    await w.tick(3500);
    await buzz(g, 'c24', 1, names.length);
    const all = teams || names.length;
    await look(g.tv, '想到了 ' + label, TV, tv, {
      rows: '.c24-order li',
      stack: ['.mm-top', '.c24-cards', '.c24-order'],
      all,
    });
  }

  // 我畫我猜：4 隊長隊名都答過
  g = await start('dg', room(LONG, 4), {});
  await g.host.act('setMode', { id: 'team' });
  await next(g);
  await w.tick(60000, true);
  await w.tick(400);
  await next(g);
  await w.tick(7600);
  const ans = Object.fromEntries(
    [0, 1, 2, 3].map((i) => [uidOf(i), { p: 'p' + (i + 1), a: '一個很長很長很長很長的答案啊啊啊啊啊啊' }]),
  );
  await buzz(g, 'dg', 0, 4, { ans: { 0: ans }, rv: { 0: true } });
  const dg = { rows: '.dg-res li', stack: ['.dg-top', '.dg-mid', '.dg-res', '.dg-ans'], all: 4 };
  await look(g.tv, '都答過', TV, tv, dg);

  // 千萬別眨眼：好多人選同一個上排的碗，頭像最多兩排、不蓋到標題
  const heads = () => {
    const out = [];
    for (const b of document.querySelectorAll('.bl-board')) {
      if (!b.checkVisibility()) continue;
      const main = b.parentNode;
      const top = main.querySelector('.bl-say,.bl-verdict');
      for (const who of b.querySelectorAll('.bl-who')) {
        const l = [...who.children].map((x) => x.getBoundingClientRect());
        const n = new Set(l.map((r) => Math.round(r.top + r.height / 2))).size;
        if (n > 2) out.push(`頭像 ${n} 排`);
        const up = Math.min(...l.map((r) => r.top));
        const say = top.getBoundingClientRect().bottom;
        if (up < say - 1) out.push(`頭像 ${Math.round(up)} 蓋到標題 ${Math.round(say)}`);
        if (l.some((r) => r.left < 0 || r.right > innerWidth)) out.push('頭像出界');
      }
      if (!b.querySelector('.bl-who')) out.push('沒有頭像');
    }
    return out;
  };
  for (const teams of [0, 4])
    for (const n of teams ? [4] : [5, 13]) {
      g = await start('blink', room(teams ? LONG : NAMES, teams), { solo: !teams });
      if (teams) await g.host.act('setMode', { id: 'team' });
      await g.host.act('blFlag', { id: 'cus' });
      await g.host.choose('[data-f=c][data-i="0"]', '12');
      await next(g);
      await w.tick(60000, true);
      await w.tick(400);
      const m = g.play();
      const gold = await g.tv.page.evaluate(async (m) => {
        const x = await import('/test/games/blink/mix.js');
        return x.mix(m.seed, m.lv, x.levels(m.run)[0], m.run.trick);
      }, m);
      const row = gold.spots.map((x, i) => i).filter((i) => !gold.spots[i][1] && i !== gold.end);
      // 都選同一個空碗、都選對、一個碗兩個人或一隊
      for (const [what, bowl] of [
        ['', () => row[0]],
        [' 猜對', () => gold.end],
        [' 分開', (i) => row[teams ? i : i >> 1]],
      ]) {
        const l = Object.fromEntries(
          Array.from({ length: n }, (_, i) => [
            i,
            { s: teams ? 't' + i : 'p' + (i + 1), b: bowl(i), p: 'p' + (i + 1) },
          ]).filter(([, x]) => x.b !== undefined),
        );
        await w.edit(() => (g.play().rv = { [m.q]: { at: w.time - 9000, l } }));
        const label = `眨眼 ${teams ? '隊' : ''}${n}${what}`;
        await look(g.tv, label, TV, heads);
        for (const d of [g.ann, g.host]) await look(d, label, [[375, 667], ...SMALL], heads);
      }
    }

  if (bad.length) throw new Error('版面不對：\n      ' + bad.join('\n      '));
};
