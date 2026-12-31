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

  // 品項：預設五樣電視放得下；打了沒按「存」就按下一步，先存再繼續
  await again(w);
  g = await startGame(w, 'bottle', {}, { solo: true });
  await g.tv.sees('瓶蓋', '胡椒罐', '寶特瓶', '杯墊', '面紙包');
  await next(g.host);
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [375, 667],
  ]) {
    await g.tv.page.setViewportSize({ width, height });
    const cut = await g.tv.page.evaluate(() => {
      const reel = document.querySelector('.bt-reel');
      const span = reel.querySelector('span');
      span.textContent = '胡椒罐';
      reel.style.setProperty('--fit', 3);
      return [...document.querySelectorAll('.bt > *,.bt li,.bt-reel span')].some((el) => {
        const r = el.getBoundingClientRect();
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
      });
    });
    if (cut) throw new Error('電視放不下預設品項 ' + width);
  }
  await w.snap('預設品項');
  await again(w);
  g = await startGame(w, 'bottle', {}, { solo: true });
  await g.host.type('[data-draft=items]', '只有一樣');
  await next(g.host);
  await g.host.sees('至少兩樣');
  want(g.play().who, undefined, '一樣不能開始');
  await g.host.type('[data-draft=items]', '水瓶、可樂 茶');
  await next(g.host);
  want(g.play().items, '水瓶 可樂 茶', '選人時自動存');
  want(g.play().who, 'p1', '存完繼續選人');
  await next(g.host);
  await w.tick(3000);
  await g.tv.sees(['水瓶', '可樂', '茶'][g.play().i]);
  // 沒改過的欄位跟著資料庫：另一位主持人改了，不能被蓋回去
  await w.edit((d) => (d.rooms.PARTY2.play.bottle.items = '甲 乙'));
  await next(g.host);
  await next(g.host);
  want(g.play().items, '甲 乙', '沒改過不能蓋掉別人的');
  await w.tick(3000);
  // 抽完改了再按「再抽」：抽的是新的那幾樣
  if (!(await g.host.page.locator('[data-draft=items]').count())) await g.host.act('setToggle');
  await g.host.type('[data-draft=items]', '丙 丁 戊 己');
  await g.host.act('btSpin');
  want(g.play().items, '丙 丁 戊 己', '抽的時候自動存');
  await w.tick(3000);
  await g.tv.sees(['丙', '丁', '戊', '己'][g.play().i]);

  // 聲音：沒電視從主持人手機出，轉到一半重新整理不補播；有電視只從電視出一次
  const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join());
  await again(w);
  g = await startGame(w, 'bottle', {}, { solo: true, noTv: true });
  await g.host.tap('#sound');
  await next(g.host);
  await heard(g.host);
  await next(g.host);
  want(await heard(g.host), 'roll.mp3', '沒電視開始轉');
  await g.host.act('watch'); // 在自己手機上看投影，不能播兩次
  await w.tick(3000);
  want(await heard(g.host), 'boom.mp3', '沒電視停下來');
  want(await heard(g.ann), '', '玩家手機安靜');
  await g.host.tap('[data-fc=close]');
  await next(g.host);
  await next(g.host);
  await g.host.page.reload();
  await w.tick(500);
  await g.host.tap('[data-tab=game]');
  await w.tick(3000);
  want(/roll|boom/.test(await heard(g.host)), false, '重新整理補播');
  await again(w);
  g = await startGame(w, 'bottle', {}, { solo: true });
  await next(g.host);
  await heard(g.tv);
  await next(g.host);
  await w.tick(3000);
  want(await heard(g.tv), 'boom.mp3', '電視的聲音'); // 測試開著「減少動態」，電視直接停、不轉
  want(await heard(g.host), '', '有電視時主持人手機安靜');
};
