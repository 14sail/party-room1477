// 瓶步青雲：不分隊、分隊輪流推、主持人下場、沒電視、沒分到隊的人
const { startGame, more } = require('../room-setup.cjs');
const picked = (d) =>
  d.page.locator('[data-act=pick][aria-pressed=true]').evaluateAll((l) => l.map((b) => b.dataset.id).join());
const want = (got, ok, what) => {
  if (got !== ok) throw new Error(what + '：要 ' + ok + '，現在是 ' + got);
};
const again = async (w) => {
  await w.close();
  w.devices = [];
};
// 主持人只按最大那顆
const next = (d) => d.tap('.next .go');
// 沒電視時玩家先看到投影：關掉，改看自己手機的遊戲分頁
const own = async (d) => {
  if (await d.page.locator('#focus').isVisible()) await d.tap('[data-fc=close]');
  await d.tap('[data-tab=game]');
};

module.exports = async (w) => {
  // 不分隊：一路只按下一步
  let g = await startGame(w, 'bottle', {}, { solo: true });
  await g.host.sees('要推的東西');
  await next(g.host);
  await g.tv.sees('小安');
  await own(g.ann);
  await g.ann.sees('輪到你推', '還沒抽', '下一個：阿寶');
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p1']) {
    want(g.play().who, id, '輪到');
    await next(g.host);
    await g.host.sees('抽選中');
    await w.tick(3000);
    want(await picked(g.host), 'p:' + id, '預選');
    await next(g.host);
  }
  want(g.play().t, undefined, '換人後上一個抽到的要清掉');
  await g.tv.sees('？');
  await w.snap('不分隊');
  await w.edit((d) => delete d.rooms.PARTY2.players.p2); // 正在推的人被刪
  await g.host.sees('等主持人選人');
  await next(g.host);
  want(g.play().who, 'p1', '刪人後');

  // 分隊：紅藍輪流，隊員照順序；沒分到隊的人不會輪到
  await again(w);
  g = await startGame(w, 'bottle');
  await w.edit((d) => delete d.rooms.PARTY2.players.p4.team);
  await g.host.act('setMode', { id: 'team' });
  for (const [id, team] of [
    ['p1', 't0'],
    ['p2', 't1'],
    ['p3', 't0'],
    ['p2', 't1'],
  ]) {
    await next(g.host);
    want(g.play().who, id, '隊伍輪到');
    await next(g.host);
    await w.tick(3000);
    want(await picked(g.host), 't:' + team, '隊伍預選');
  }
  await g.tv.sees('藍隊', '阿寶');
  await g.host.act('btTeam', { id: 't0' }); // 紅隊上次是凱西，換回小安
  want(g.play().who, 'p1', '再點紅隊');
  await g.host.act('btTeam', { id: 't0' });
  want(g.play().who, 'p3', '同一隊再點一次');
  await next(g.host);
  await w.tick(3000);
  const t = g.play().t;
  await g.host.act('btSub', { id: 'p1' }); // 凱西不推
  want(g.play().who + g.play().t, 'p1' + t, '同隊換人要留著抽到的');
  await g.tv.sees('紅隊', '小安');
  // 隊名、名字都十個字：手機投影不能橫向超出
  await w.edit((d) => {
    d.rooms.PARTY2.teams.t0.n = '隊名有十個字這麼長啊';
    d.rooms.PARTY2.players.p1.n = '名字有十個字這麼長啊';
  });
  await g.host.act('watch');
  await g.host.page.setViewportSize({ width: 375, height: 667 });
  const over = await g.host.page.evaluate(() =>
    [...document.querySelectorAll('#focus .bt *')].some((el) => el.getBoundingClientRect().right > innerWidth),
  );
  if (over || !(await g.host.page.locator('#focus .bt-who .chip').count())) throw new Error('手機投影橫向超出');
  await g.host.tap('[data-fc=close]');
  await w.snap('分隊');

  // 主持人＋玩家、沒電視
  for (const noTv of [false, true]) {
    await again(w);
    g = await startGame(w, 'bottle', {}, { plays: true, solo: true, noTv });
    await next(g.host);
    await next(g.host);
    await w.tick(3000);
    await g.host.sees('小安 推', '下一個：阿寶');
    await next(g.host);
    await next(g.host);
    await w.tick(3000);
    await next(g.host);
    await g.host.sees('輪到你推');
    await next(g.host);
    await w.tick(3000);
    await more(g.host, 'score');
    want(await picked(g.host), 'p:p3', '主持列預選');
    await g.host.act('scoreMany', { d: 50 });
    await own(g.ann);
    await g.ann.sees('凱西 推', '下一個：David');
    await w.snap(noTv ? '下場玩沒電視' : '下場玩');
  }
};
