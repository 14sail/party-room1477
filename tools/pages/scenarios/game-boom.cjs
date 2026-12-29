// 轟隆隆：算式、從擺船玩到打沉全部、加分、再一局、結束。每一次寫入都會過 firebase-rules.json（被擋就算失敗）
// kit 是其他 game-boom-* 共用的動作
const path = require('path');
const { pathToFileURL } = require('url');
const { startGame, endGame, ROOM } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

const math = (w) => import(pathToFileURL(path.join(w.dir, 'test/games/boom/fleet.js')));

const diff = (a, b) => {
  const i = [...a].findIndex((c, j) => c !== b[j]);
  return `…${a.slice(i - 80, i + 60)} → ${b.slice(i - 20, i + 60)}`;
};

const kit = (w) => {
  const k = {
    must,
    g: null,
    open: async (opt = {}, cf, extra) => {
      if (w.devices.length) await w.close();
      w.devices = [];
      k.g = await startGame(w, 'boom', extra, opt);
      if (cf) await w.edit((d) => (d.rooms[ROOM].play = { boom: { cf } }));
      return k.g;
    },
    next: async (text) => {
      const b = k.g.host.page.locator('.next .go');
      const now = await b.innerText();
      must(now === text, `下一步應該是「${text}」，現在是「${now}」`);
      await k.g.host.tap('.next .go');
    },
    pick: async (a, b) => {
      await k.g.host.choose('[data-draft=bma]', a);
      await k.g.host.choose('[data-draft=bmb]', b);
      await k.g.host.page.evaluate(() => document.activeElement.blur());
      await w.tick(200);
    },
    count: async (d, sel, n) => {
      const now = await d.page.locator(sel).count();
      must(now === n, `${d.name} 的 ${sel} 應該有 ${n} 個，現在有 ${now} 個`);
    },
    shots: () => Object.keys(k.g.play().shot || {}).length - 1,
    wait: (ms = 3100) => w.tick(ms, true).then(() => w.tick(200)), // 直接跳過去
    // 第 s 邊的船格（還沒被打的）；hit 是 false 就給空格
    cells: (s, hit = true) => {
      const { n, fleet, dot = {} } = k.g.play();
      return Array.from({ length: n * n }, (_, i) => i).filter(
        (i) => (fleet[s].m[i] !== undefined) === hit && dot[`${1 - s}_${i}`] === undefined,
      );
    },
    aim: (d, c) => d.act('bmAim', { d: c }),
    fire: async (d, c, still) => {
      const was = k.shots();
      await k.aim(d, c);
      await d.act('bmFire');
      must(k.shots() === was + 1, `${d.name} 打第 ${c} 格沒有成立`);
      if (!still) await k.wait();
    },
    // 小手機不用捲就看得到整片海和「發射」；每一格都是一樣大的正方形
    fits: async (d) => {
      const old = d.page.viewportSize();
      await d.page.setViewportSize({ width: 375, height: 667 });
      const at = await d.page.evaluate(() => {
        scrollTo(0, 0);
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const size = [...document.querySelectorAll('.bm-sea.on .bm-c')].map((c) => c.getBoundingClientRect());
        const bar = document.querySelector('.host-bar');
        return {
          low: box('.bm-fire').bottom,
          end: bar ? box('.host-tag').top : innerHeight,
          odd: size.filter((b) => Math.abs(b.width - b.height) > 1.5 || Math.abs(b.width - size[0].width) > 1.5).length,
          wide: document.documentElement.scrollWidth,
          cell: Math.round(size[0].width),
        };
      });
      must(
        at.low <= at.end && !at.odd && at.wide <= 375 && at.cell >= 25,
        `${d.name} 的海或發射鈕放不好：${JSON.stringify(at)}`,
      );
      await d.page.setViewportSize(old);
    },
    canFire: (d) => d.page.locator('.bm-fire').count(),
    // 換掉還沒沉的船，這台的整份 HTML 都不能變：變了就是看得出位置
    hidden: async (d, s, should = true) => {
      const html = async () =>
        (await d.page.evaluate(() => document.documentElement.outerHTML)).replace(/--t:[^"]*ms/g, '');
      const fleet = k.g.play().fleet[s];
      const swap = (f) => w.edit((x) => (x.rooms[ROOM].play.boom.fleet[s] = f));
      const before = await html();
      // 換一組位置不同、但打過的格子結果都一樣的船
      const { shuffled } = await math(w);
      const { n, dot = {} } = k.g.play();
      const shot = Object.keys(dot)
        .filter((x) => x[0] === String(1 - s))
        .map((x) => x.slice(2));
      const fits = (f) =>
        shot.every((c) => (f.m[c] === undefined) === (fleet.m[c] === undefined)) &&
        JSON.stringify(f.b) !== JSON.stringify(fleet.b);
      let other = shuffled(n);
      while (!fits(other)) other = shuffled(n);
      await swap({ ...fleet, ...other });
      const after = await html();
      const same = after === before;
      await swap(fleet);
      must(
        same === should,
        `${d.name} ${should ? '看得到' : '應該看得到'}第 ${s} 邊的船${should ? `：${diff(before, after)}` : ''}`,
      );
    },
    picked: async (ids) => {
      const on = await k.g.host.page
        .locator('[data-act=pick][aria-pressed=true]')
        .evaluateAll((l) => l.map((b) => b.dataset.id).join());
      must(on === ids, `預選的應該是 ${ids}，現在是 ${on}`);
    },
    // 兩邊都用手機按「好了」，主持人按「開始」，等開戰那 3 秒
    ready: async (...list) => {
      for (const d of list) await d.act('bmOk');
      await k.next('開始');
      await k.wait();
    },
  };
  return k;
};

// 算式：亂數擺的都合法、轉方向不會跑掉、隨機打一局每一發都輪得對
function checkMath({ LENS, build, shipsOf, shuffled, turned, moved, fold, shipAt }) {
  for (const n of [8, 10])
    for (let i = 0; i < 300; i++) {
      const f = shuffled(n);
      const list = shipsOf(f);
      must(list.map((b) => b.l).join() === LENS[n].join(), '船的長度不對');
      must(Object.keys(f.m).length === LENS[n].reduce((a, b) => a + b), '船重疊了');
      must(JSON.stringify(build(n, list)) === JSON.stringify(f), '重排的結果不一樣');
      list.forEach((b, k) => {
        const t = turned(n, list, k);
        must(!t || (t.b[k].d === 1 - b.d && Object.keys(t.m).length === Object.keys(f.m).length), '轉方向壞了');
      });
    }
  const edge = { b: { 0: { c: 7, d: 1, l: 4 }, 1: { c: 0, d: 0, l: 3 } } };
  must(turned(8, shipsOf(edge), 0).b[0].c === 28, '靠右邊的船要繞著下一格轉');
  must(!moved(8, shipsOf(edge), 0, 7, 5) && !moved(8, shipsOf(edge), 1, 6, 0), '超出海面也擺得下');
  must(!moved(8, shipsOf(edge), 1, 5, 0), '疊在一起也擺得下');
  // 一人一發、限時：1 段 18 秒，超時就換，換回來是下一個隊員
  const c = { n: 8, again: false, len: 15000, gap: 3000, fleet: [shuffled(8), shuffled(8)], shot: [] };
  c.shot = [{ i: 0, s: 1, c: -1, w: 0, h0: 0, h1: 0, at: 0 }];
  const at = (t) => fold(c, t);
  must(at(17999).side === 0 && at(18000).side === 1 && at(36000).side === 0, '超時沒有換邊');
  must(at(36000).turns.join() === '1,1' && at(18000).from === 21000 && at(18000).to === 36000, '超時的時間不對');
  const hit = Array.from({ length: 64 }, (_, i) => i).find((i) => shipAt(c, 1, i) !== null);
  c.shot = c.shot.concat({ i: 1, s: 0, c: hit, w: 0, h0: 1, h1: 0, at: 5000 });
  must(at(5000).side === 1 && fold({ ...c, again: true }, 5000).side === 0, '打中再打不對');
}

module.exports = async (w) => {
  checkMath(await math(w));

  const k = kit(w);
  const { count, next } = k;
  const g = await k.open({ solo: true });
  await g.host.notSees('重擺');
  await next('擺船');
  await g.host.sees('先選誰對誰');
  await k.pick('p1', 'p2');
  await next('擺船');
  await g.tv.sees('擺船中');
  // 手機自動擺好；重新整理不會換掉
  await count(g.ann, '.bm-put .bm-ship', 4);
  const mine = () => JSON.stringify(g.play().fleet[0].b);
  let was = mine();
  await g.ann.page.reload();
  await w.tick(600);
  await g.ann.tap('[data-tab=game]');
  must(mine() === was, '重新整理後換了一組船');
  await g.ann.act('bmMix', { id: 0 }); // 測試的亂數固定，重新整理後第一組會一樣
  was = mine();
  await g.ann.act('bmMix', { id: 0 });
  must(mine() !== was, '重擺沒有換');
  await w.snap('擺船');

  // 拖船：放得下就存，放不下彈回去；頁面不能跟著捲
  const ships = [
    { c: 0, d: 0, l: 4 },
    { c: 16, d: 0, l: 3 },
    { c: 32, d: 0, l: 3 },
    { c: 48, d: 0, l: 2 },
  ];
  const m = {};
  ships.forEach((b, i) => Array.from({ length: b.l }, (_, j) => (m[b.c + j] = i)));
  await w.edit((d) => (d.rooms[ROOM].play.boom.fleet[0] = { b: { ...ships }, m, p: 'p1' }));
  const dragTo = async (i, dx, dy) => {
    const r = await g.ann.page.locator(`.bm-put .bm-ship[data-d="${i}"]`).boundingBox();
    const u = (await g.ann.page.locator('.bm-put').boundingBox()).width / 8;
    const [x, y] = [r.x + u / 2, r.y + u / 2];
    await g.ann.page.mouse.move(x, y);
    await g.ann.page.mouse.down();
    await g.ann.page.mouse.move(x + (dx * u) / 2, y + (dy * u) / 2);
    await g.ann.page.mouse.move(x + dx * u, y + dy * u);
    const bad = await g.ann.page.locator('.bm-ship.drag.bad').count();
    await g.ann.page.mouse.up();
    await w.tick(200);
    return bad;
  };
  const ship = (i) => g.play().fleet[0].b[i];
  must(!(await dragTo(0, 3, 1)) && ship(0).c === 11 && ship(0).d === 0, `拖船沒有存：${JSON.stringify(ship(0))}`);
  must((await dragTo(1, 2, -1)) && ship(1).c === 16, '疊到別艘還是存了');
  must((await dragTo(1, 7, 0)) && ship(1).c === 16, '超出海面還是存了');
  await g.ann.act('bmTurn', { d: 1 });
  must(ship(1).d === 1, '點一下沒有轉方向');
  const touch = await g.ann.page
    .locator('.bm-put .bm-ship')
    .first()
    .evaluate((e) => getComputedStyle(e).touchAction);
  must(touch === 'none', '拖船時頁面會跟著捲');

  // 好了就鎖住；主持人可以請他重擺
  await g.host.sees('等兩邊擺好');
  await g.ann.act('bmOk');
  await g.ann.sees('好了，等對方');
  await count(g.ann, '.bm-put', 0);
  await g.host.sure('bmClear', { id: 0 });
  await w.tick(2300);
  await count(g.ann, '.bm-put .bm-ship', 4);
  await g.ann.act('bmOk');
  await g.bob.act('bmOk');
  await next('開始');
  await g.tv.sees('開戰！');
  await w.snap('開戰');
  await count(g.ann, '.bm-fire', 0); // 開戰的 3 秒不能打
  await k.wait();
  await g.tv.sees('輪到 小安', '剩 4 艘');
  await g.bob.sees('輪到 小安', '我的海');
  await count(g.bob, '.bm-fire', 0);

  // 先瞄準、可以改、再發射；砲彈飛完才知道結果
  const [miss, miss2] = k.cells(1, false);
  await k.aim(g.ann, miss);
  await k.aim(g.ann, miss2);
  await count(g.ann, '.bm-c.aim', 1);
  await k.fits(g.ann);
  await g.ann.act('bmFire');
  for (const d of [g.ann, g.bob, g.tv]) {
    await d.sees('小安 開砲！');
    await d.notSees('沒中');
    must((await d.page.locator('.bm-shell').count()) > 0, `${d.name} 沒有砲彈`);
  }
  await count(g.tv, '.bm-c.miss', 0);
  await w.tick(1000);
  for (const d of [g.ann, g.bob, g.tv]) await d.sees('沒中');
  await count(g.tv, '.bm-fx.miss', 1);
  await w.snap('沒中');
  await k.wait();
  await g.bob.sees('輪到你開砲！');

  // 打中再打一次、打沉露出那艘
  await k.fire(g.bob, k.cells(0)[0]);
  await g.bob.sees('輪到你開砲！');
  await k.fire(g.bob, k.cells(0, false)[0]);
  const two = k.cells(1).filter((c) => g.play().fleet[1].m[c] === 3);
  await k.fire(g.ann, two[0]);
  await count(g.tv, '.bm-ship', 0);
  await g.tv.page.evaluate(() => window.__heard.splice(0));
  await k.fire(g.ann, two[1], true);
  await count(g.tv, '.bm-ship', 0);
  await w.tick(1000);
  for (const d of [g.ann, g.tv]) await d.sees('擊沉！');
  await g.bob.sees('被擊沉了！');
  await count(g.bob, '.bm-say.hurt', 1);
  await count(g.tv, '.bm-say.hurt', 0);
  await count(g.tv, '.bm-ship.sunk.new', 1);
  for (const d of [g.ann, g.bob, g.tv]) await count(d, '.bm-show', 1);
  // 坐鴨子的是被打沉那邊選的角色（阿寶選林寶），不是打的人（小安選綠忍者）
  for (const d of [g.ann, g.bob, g.tv]) {
    await count(d, '.bm-show .bm-pal img.cast', 3);
    await count(d, '.bm-show .bm-pal .px:not(.cast)', 0);
  }
  const heard = await g.tv.page.evaluate(() => window.__heard.splice(0));
  must(heard.join() === 'whoosh.mp3,beng.mp3', `擊沉的聲音不對：${heard}`);
  await w.snap('擊沉');
  await k.wait();
  await count(g.tv, '.bm-ship.new', 0);
  await count(g.tv, '.bm-show', 0);
  await g.tv.sees('剩 3 艘');

  // 沒選角色：坐鴨子的是小船員
  await w.edit((d) => delete d.rooms[ROOM].players.p2.av);
  const three = k.cells(1).filter((c) => g.play().fleet[1].m[c] === 2);
  for (const c of three) await k.fire(g.ann, c, c === three[2]);
  await w.tick(1000);
  await count(g.tv, '.bm-show > .bm-crew', 3);
  await count(g.tv, '.bm-show .bm-pal', 0);
  await k.wait();
  await w.edit((d) => (d.rooms[ROOM].players.p2.av = 'lin'));

  // 打沉全部：預選贏的人；再一局先後對調
  for (let c = k.cells(1)[0]; c !== undefined; c = k.cells(1)[0]) await k.fire(g.ann, c);
  for (const d of [g.host, g.ann, g.bob, g.tv]) await d.sees('小安 贏了！');
  // 贏的跳舞、輸的剩鴨子；手機先看自己的
  await count(g.tv, '.bm-half.win .bm-end.win', 1);
  await count(g.tv, '.bm-half.lose .bm-end.lose', 1);
  await count(g.ann, '.bm > .bm-sea .bm-end.win', 1);
  await count(g.bob, '.bm > .bm-sea .bm-end.lose', 1);
  await k.picked('p:p1');
  await g.host.act('scoreMany', { d: 50 });
  await w.snap('贏了');
  await next('再一局');
  const names = Object.values(g.play().sides).map((s) => s.id);
  must(names.join() === 'p2,p1' && !g.play().shot, `先後沒有對調：${names}`);
  await k.ready(g.ann, g.bob);
  await g.bob.sees('輪到你開砲！');
  await endGame(w, g, ['cf']);
};
module.exports.kit = kit;
