// 轟隆隆（隊對隊）：隊員輪流、只讓小隊長、記號只有隊友看得到、換人換隊、兩支手機同時按、三隊選兩隊
const { kit } = require('./game-boom.cjs');
const { openPlayer, ROOM } = require('../room-setup.cjs');

module.exports = async (w) => {
  const k = kit(w);
  const { must, next, count } = k;
  const enter = async (name, pid) => {
    await w.edit((d) => (d.rooms[ROOM].joined[name] = 'abcdefghij'));
    const d = await openPlayer(w, name);
    await d.act('iam', { id: pid });
    await d.act('avDone');
    await d.tap('[data-tab=game]');
    return d;
  };

  // ---- 剛好兩隊就自動選好；沒小隊長的由第一個有手機的人擺 ----
  let g = await k.open();
  await g.host.act('setMode', { id: 'team' });
  const cath = await enter('cath', 'p3');
  const dave = await enter('dave', 'p4');
  await next('擺船');
  await count(g.ann, '.bm-put', 1);
  await count(cath, '.bm-put', 0);
  await cath.sees('小安 在擺船');
  await count(cath, '.bm-ship', 4); // 自己隊的船看得到
  must(g.play().fleet[1].p === 'p2', '藍隊應該由阿寶擺');
  // 擺的人離開：換下一個人接著擺
  await w.edit((d) => delete d.rooms[ROOM].players.p2.by);
  await count(dave, '.bm-put .bm-ship', 4);
  await dave.act('bmOk');
  await w.edit((d) => (d.rooms[ROOM].players.p2.by = 'bob'));
  await k.ready(g.ann);
  for (const d of [g.ann, cath, g.tv]) await k.hidden(d, 1);
  for (const d of [g.bob, dave, g.tv]) await k.hidden(d, 0);

  // 記號：隊友看得到，對手、電視、主持人都沒有
  await g.ann.sees('輪到你開砲！');
  const spot = k.cells(1)[0];
  await cath.act('bmNote', { d: spot });
  await count(cath, '.bm-note.me', 1);
  await count(g.ann, '.bm-note', 1);
  for (const d of [g.bob, dave, g.tv, g.host]) await count(d, '.bm-note', 0);
  await w.snap('記號');
  await k.fire(g.ann, spot);
  await count(g.ann, '.bm-note', 0); // 打過的格子不用再標
  await g.ann.sees('輪到你開砲！'); // 打中同一個人續打
  await k.fire(g.ann, k.cells(1, false)[0]);
  await g.bob.sees('輪到你開砲！');
  // 對方在打的時候，點小張的海也能做記號；再點一次擦掉
  const other = k.cells(1)[0];
  await w.tick(700); // 剛換人的 0.6 秒內不收
  await cath.act('bmFlip');
  await cath.act('bmNote', { d: other });
  must(g.play().note[0].p3 === other, '沒有記下來');
  await cath.act('bmNote', { d: other });
  must(!g.play().note, '再點一次沒有擦掉');

  // 主持人和輪到的人同時按：只成立一次，慢的那支安靜恢復
  const free = k.cells(0, false);
  await k.aim(g.bob, free[0]);
  await k.aim(g.host, free[1]);
  await Promise.all([g.bob, g.host].map((d) => d.page.evaluate(() => document.querySelector('.bm-fire').click())));
  await w.tick(200);
  must(k.shots() === 3, `同時按成立了 ${k.shots() - 2} 發`);
  for (const d of [g.bob, g.host]) must(!(await d.page.locator('#toast').innerText()), '同時按不用跳錯誤');
  w.expectProblem(/PERMISSION_DENIED/);
  await k.wait();
  await cath.sees('輪到你開砲！'); // 換紅隊的下一個人
  await k.fire(cath, k.cells(1, false)[0]);
  await dave.sees('輪到你開砲！');
  // 輪到的人換到別隊：他們隊剩下的人接著打
  await w.edit((d) => (d.rooms[ROOM].players.p4.team = 't0'));
  await g.bob.sees('輪到你開砲！');
  await count(dave, '.bm-fire', 0);
  await k.fire(g.bob, k.cells(0)[0]);
  await g.host.sure('bmEnd');
  await g.tv.sees('平手！');
  await k.picked('t:t0,t:t1');
  await w.snap('隊伍平手');

  // ---- 只讓小隊長：一直是他；主持人下場當隊員，只能看和做記號 ----
  g = await k.open({ caps: true, plays: true });
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await next('擺船');
  must(g.play().how === 'cap', '沒有記下只讓小隊長');
  await k.hidden(g.host, 1);
  await k.ready(g.ann, g.bob);
  await g.host.sees('這一場由小隊長小安按');
  await count(g.host, '.bm-fire', 0);
  await g.host.act('bmNote', { d: k.cells(1)[0] });
  await count(g.ann, '.bm-note', 1);
  await k.fire(g.ann, k.cells(1, false)[0]);
  await k.fire(g.bob, k.cells(0, false)[0]);
  await g.ann.sees('輪到你開砲！');
  // 小隊長換人：新的接著打
  await w.edit((d) => (d.rooms[ROOM].teams.t0.cap = 'p3'));
  await g.host.sees('輪到你開砲！');
  await k.hidden(g.host, 1);
  await k.fire(g.host, k.cells(1)[0]);
  await g.host.act('sheet', { id: 'more' });
  await g.host.act('sheetSec', { id: 'game' });
  await g.host.sure('bmEnd');
  await g.tv.sees('紅隊 贏了！');
  await g.host.sees('紅隊 贏');
  await w.snap('只讓小隊長');

  // ---- 三隊：選兩隊打，沒打的那隊只能看 ----
  g = await k.open({}, null, {});
  await w.edit((d) => {
    d.rooms[ROOM].teams.t2 = { n: '綠隊', o: 2 };
    d.rooms[ROOM].players.p2.team = 't2';
  });
  await g.host.act('setMode', { id: 'team' });
  await next('擺船');
  await g.host.sees('先選誰對誰');
  await k.pick('t0', 't1');
  await next('擺船');
  await count(g.bob, '.bm-ship', 0);
  await g.host.act('bmOk', { id: 1 }); // 藍隊只剩沒手機的 David
  await k.ready(g.ann);
  await k.hidden(g.bob, 1);
  await count(g.bob, '[data-act=bmNote]', 0);
  await k.fire(g.ann, k.cells(1, false)[0]);
  await g.host.sees('幫 David');
  await k.fire(g.host, k.cells(0, false)[0]);
  await w.snap('三隊');
};
