// 米有那麼簡單：個人挑人比、分隊、主持人下場、沒電視、六欄放得下、有人被刪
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
const next = (d) => d.tap('.next .go');
const fill = (d, k, t, v) => d.type(`[data-app=rice][data-k=${k}][data-t=${t}]`, String(v));
const fillAll = async (d, all) => {
  for (const [t, q, m] of all) {
    await fill(d, 'q', t, q);
    await fill(d, 'm', t, m);
  }
};
// 投影裡每一格都沒有被切掉、也沒有超出畫面
const fits = async (d, what) => {
  const bad = await d.page.evaluate(() =>
    [...document.querySelectorAll('#focus .rc-col,#focus .rc-col *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const c = el.closest('.rc-col').getBoundingClientRect();
        return (
          r.right > innerWidth + 1 ||
          r.bottom > innerHeight + 1 ||
          r.left < c.left - 1 ||
          r.right > c.right + 1 ||
          r.top < c.top - 1 ||
          r.bottom > c.bottom + 1 ||
          el.scrollWidth > el.clientWidth + 1
        );
      })
      .map((el) => el.className + ' ' + el.textContent),
  );
  if (bad.length) throw new Error(what + ' 放不下：' + bad.join('｜'));
};
// 玩家關掉被拉過去看的投影，改看自己手機的遊戲分頁
const own = async (d) => {
  await d.tap('[data-tab=game]');
};

module.exports = async (w) => {
  // 不分隊：挑人、缺數字、公布、同差距、收起來改、再一局
  let g = await startGame(w, 'rice', {}, { solo: true });
  await next(g.host);
  await g.host.sees('先挑 2 到 6 個人');
  for (const id of ['p1', 'p2', 'p4']) await g.host.act('rcPick', { id });
  await g.host.act('rcPick', { id: 'p2' }); // 再點一次就不比
  await g.host.act('rcPick', { id: 'p2' });
  await fillAll(g.host, [
    ['p1', 100, 110],
    ['p2', 100, 90],
  ]);
  await next(g.host);
  await g.host.sees('還缺 David 的數字');
  await fill(g.host, 'q', 'p4', 50);
  await g.host.page.fill('[data-app=rice][data-k=m][data-t=p4]', '99'); // 打完馬上按，不等它自己存
  await next(g.host);
  await own(g.ann);
  await g.ann.notSees('差 10 克'); // 電視還在跳，手機先不說
  await w.tick(4000);
  await g.ann.sees('小安（你）', '差 10 克', '差 49 克', '最接近');
  want(await picked(g.host), 'p:p1,p:p2', '同差距都預選');
  await w.snap('不分隊');
  await g.host.act('rcHide');
  await fill(g.host, 'm', 'p1', 100);
  await next(g.host);
  await w.tick(4000);
  await g.tv.sees('剛剛好');
  want(await picked(g.host), 'p:p1', '改過再公布');
  await w.edit((d) => delete d.rooms.PARTY2.players.p1); // 有人被刪，畫面不能壞
  await g.tv.notSees('小安');
  await next(g.host);
  want(Object.keys(g.play()).join(), 'n,pick', '再一局只留挑好的人和新的局號');
  want(g.play().pick, 'p1,p4,p2', '再一局還是這些人');

  // 舊資料 open: true 也要能看
  await w.edit(
    (d) => (d.rooms.PARTY2.play.rice = { pick: 'p2,p4', open: true, q: { p2: 5, p4: 5 }, m: { p2: 5, p4: 6 } }),
  );
  await own(g.bob);
  await g.bob.sees('剛剛好', '差 1 克');

  // 六個人、名字十個字、五位數：電視兩種大小、直的手機
  await w.edit((d) => {
    const r = d.rooms.PARTY2;
    r.players = {};
    ['ann', 'bob', '', '', '', ''].forEach((by, i) => {
      r.players['x' + i] = { n: i + '個字的名字真的很長', o: i, ...(by ? { by, av: 'lin' } : {}) };
    });
    const all = (v) => Object.fromEntries(Object.keys(r.players).map((k) => [k, v]));
    r.play.rice = { pick: Object.keys(r.players).join(), q: all(99999), m: all(11111), open: true };
  });
  await w.tick(500);
  await fits(g.tv, '1280x720');
  await w.snap('六個人');
  await g.tv.page.setViewportSize({ width: 1024, height: 768 });
  await fits(g.tv, '1024x768');
  await w.edit((d) => {
    d.rooms.PARTY2.info.tv = false;
    d.rooms.PARTY2.focus.t += 1; // 重新投影，手機再被拉過去
  });
  for (const height of [667, 812]) {
    await g.ann.page.setViewportSize({ width: 375, height });
    await fits(g.ann, '375x' + height);
  }

  // 分隊：隊伍預選；沒分到隊的人也看得到；公布後換成個人不會壞
  await again(w);
  g = await startGame(w, 'rice');
  await w.edit((d) => delete d.rooms.PARTY2.players.p2.team);
  await fillAll(g.host, [
    ['t0', 100, 130],
    ['t1', 200, 190],
  ]);
  await next(g.host);
  await w.tick(4000);
  await own(g.ann);
  await own(g.bob);
  await g.ann.sees('紅隊（你）', '差 30 克');
  await g.bob.sees('藍隊', '差 10 克');
  want(await picked(g.host), 't:t1', '隊伍預選');
  await g.host.act('setToggle');
  await g.host.act('setMode', { id: 'solo' });
  await g.tv.sees('等主持人挑人');
  await g.host.act('rcPick', { id: 'p1' });
  await w.snap('分隊');

  // 主持人＋玩家（有電視、沒電視）：填數字、公布、要改、再一局都在同一頁
  for (const noTv of [false, true]) {
    await again(w);
    g = await startGame(w, 'rice', {}, { solo: true, plays: true, noTv });
    await g.host.act('rcPick', { id: 'p1' });
    await g.host.act('rcPick', { id: 'p3' });
    await fillAll(g.host, [
      ['p1', 100, 130],
      ['p3', 200, 190],
    ]);
    await next(g.host);
    await w.tick(4000);
    await g.host.sees('凱西（你）', '差 10 克', '收起結果');
    await more(g.host, 'score');
    want(await picked(g.host), 'p:p3', '主持列預選');
    await g.host.act('scoreMany', { d: 50 });
    await g.host.act('rcHide');
    await fill(g.host, 'm', 'p1', 100);
    await next(g.host);
    await w.tick(4000);
    await g.host.sees('剛剛好');
    await w.snap(noTv ? '下場玩沒電視' : '下場玩');
    await next(g.host);
    await g.host.sees('題目', '秤到');
  }
};
