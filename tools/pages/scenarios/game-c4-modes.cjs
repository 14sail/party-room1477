// 四子棋：隊對隊、只讓小隊長、主持人下場（不能幫有手機的對手下）、代下、沒電視、沒分到隊的人
const { startGame } = require('../room-setup.cjs');
const picked = (d) =>
  d.page.locator('[data-act=pick][aria-pressed=true]').evaluateAll((l) => l.map((b) => b.dataset.id).join());
const want = (got, ok, what) => {
  if (got !== ok) throw new Error(what + '：要 ' + ok + '，現在是 ' + got);
};
const again = async (w) => {
  await w.close();
  w.devices = [];
};
const next = (d) => d.tap('.next .go');
const canDrop = (d) => d.page.locator('[data-act=c4Drop]:not(:disabled)').count();
const drop = (d, col) => d.act('c4Drop', { d: col });

module.exports = async (w) => {
  // 不分隊、沒電視：手機輪流下，再一局沿用同兩個人
  let g = await startGame(w, 'c4', {}, { solo: true, noTv: true });
  await next(g.host);
  await g.host.sees('先選誰對誰');
  await g.host.choose('[data-draft=c4a]', 'p1');
  await g.host.choose('[data-draft=c4b]', 'p2');
  await next(g.host);
  want(await g.host.page.locator('.next').count(), 0, '下到一半沒有下一步');
  for (let i = 0; i < 3; i++) {
    await drop(g.ann, 0);
    await drop(g.bob, 1);
  }
  await drop(g.ann, 0);
  await g.bob.sees('小安 贏了');
  want(await picked(g.host), 'p:p1', '預選');
  await w.snap('不分隊');
  await next(g.host);
  await g.ann.sees('輪到你了');
  await w.edit((d) => delete d.rooms.PARTY2.players.p1); // 下到一半有人被刪，主持人代下
  await g.host.sees('已離開');
  await drop(g.host, 2);
  await g.bob.sees('輪到你了');

  // 隊對隊：剛好兩隊就預設好；隊員輪流；沒手機的主持人代下；沒分到隊的人只能看
  await again(w);
  g = await startGame(w, 'c4');
  await g.host.act('setMode', { id: 'team' });
  await w.edit((d) => delete d.rooms.PARTY2.players.p2.team);
  await next(g.host);
  await g.ann.sees('輪到你了');
  await g.bob.sees('你還沒有隊伍');
  want(await canDrop(g.bob), 0, '沒分到隊不能下');
  for (let i = 0; i < 3; i++) {
    if (i === 1) {
      await g.host.sees('凱西 還沒選名字，你幫忙下');
      await drop(g.host, 0);
    } else await drop(g.ann, 0);
    await drop(g.host, 1); // 藍隊只剩 David，沒手機
  }
  await drop(g.host, 0);
  await g.tv.sees('紅隊 贏了');
  want(await picked(g.host), 't:t0', '隊伍預選');
  await g.host.act('scoreTo', { d: 'p' });
  want(await picked(g.host), 'p:p3', '最後一手的人');
  await w.snap('隊對隊');

  // 只讓小隊長：同一隊一直是小隊長下，其他人看到原因
  await again(w);
  g = await startGame(w, 'c4', {}, { caps: true, plays: true });
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await next(g.host);
  await g.host.sees('這一場由小隊長小安按');
  want(await canDrop(g.host), 0, '不是小隊長不能下');
  for (let i = 0; i < 3; i++) {
    await drop(g.ann, 0);
    await drop(g.bob, 1);
  }
  await drop(g.ann, 0);
  await g.host.act('barScore');
  want(await picked(g.host), 't:t0', '小隊長贏');
  await w.snap('只讓小隊長');

  // 主持人＋玩家：自己下、不能幫有手機的對手下、可以幫沒手機的下
  await again(w);
  g = await startGame(w, 'c4', {}, { solo: true, plays: true });
  await g.host.choose('[data-draft=c4a]', 'p3');
  await g.host.choose('[data-draft=c4b]', 'p2');
  await next(g.host);
  await g.host.sees('輪到你了');
  await drop(g.host, 0);
  want(await canDrop(g.host), 0, '不能幫對手下');
  await g.host.tap('.host-row [data-tab=game]');
  want(await canDrop(g.host), 0, '遊戲分頁也不能幫對手下');
  await g.host.tap('[data-tab=me]');
  for (let i = 0; i < 3; i++) {
    await drop(g.bob, 1);
    await drop(g.host, 0);
  }
  await g.tv.sees('凱西 贏了');
  await g.host.act('barScore');
  want(await picked(g.host), 'p:p3', '主持列預選');
  await g.host.act('scoreMany', { d: 100 });
  await g.host.tap('.host-row [data-tab=game]');
  await g.host.act('setToggle');
  await g.host.choose('[data-draft=c4b]', 'p4');
  await next(g.host);
  await drop(g.host, 0);
  await g.host.sees('David 還沒選名字，你幫忙下');
  await drop(g.host, 1);
  await g.host.sees('輪到你了');
  await w.snap('下場玩');
};
