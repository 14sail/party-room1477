// 就你最會算的每一種情況：不分隊、分隊、只讓小隊長、主持人也玩、沒電視；整局只按「下一步」
const { startGame, openPlayer, endGame, more, shut } = require('../room-setup.cjs');
module.exports = async (w) => {
  const next = async (d, label) => {
    const now = await d.page.locator('.next .go').innerText();
    if (now !== label) throw new Error(`下一步應該是「${label}」，現在是「${now}」`);
    await d.tap('.next .go');
  };
  const again = async (more, opt) => {
    await w.close();
    w.devices = [];
    return startGame(w, 'c24', more, opt);
  };
  const count = async (d, sel, n) => {
    const now = await d.page.locator(sel).count();
    if (now !== n) throw new Error(`${d.name} 的 ${sel} 應該有 ${n} 個，現在有 ${now} 個`);
  };
  const winner = async (host, id) => {
    const on = await host.page
      .locator('[data-act=pick][aria-pressed=true]')
      .evaluateAll((l) => l.map((b) => b.dataset.id).join());
    if (on !== id) throw new Error(`預選的應該是 ${id}，現在是 ${on}`);
  };
  // 凱西（紅隊，不是小隊長）的手機
  const openCat = async () => {
    await w.edit((d) => Object.assign(d.rooms.PARTY2.players.p3, { by: 'cat', av: 'EggBoy' }));
    const cat = await openPlayer(w, 'cat');
    await cat.tap('[data-tab=game]');
    return cat;
  };

  // 不分隊
  let g = await startGame(w, 'c24', {}, { solo: true });
  await next(g.host, '出題');
  await next(g.host, '開始');
  await count(g.host, '.next .go:disabled', 1);
  await w.tick(3200);
  await g.bob.act('c24Buzz');
  await g.ann.act('c24Buzz');
  await g.bob.sees('第 1 個想到');
  await g.ann.sees('第 2 個想到');
  await g.ann.notSees('你的隊');
  // 偷看解答：中途改成下場玩，馬上消失
  await g.host.act('c24Peek');
  await g.host.sees('全部解答');
  await w.edit((d) => (d.rooms.PARTY2.hosts.host.play = true));
  await g.host.notSees('全部解答', '藏起解答', '看解答');
  await w.edit((d) => (d.rooms.PARTY2.hosts.host.play = false));
  await next(g.host, '公布解答');
  await winner(g.host, 'p:p2');
  await count(g.tv, '#focus button', 0);
  await next(g.host, '下一題');
  await g.host.sees('第 2 題');
  // 沒人想到：不預選任何人
  await next(g.host, '開始');
  await w.tick(3200);
  await next(g.host, '公布解答');
  await winner(g.host, '');
  await endGame(w, g);

  // 分隊：一隊只算最先按的人
  g = await again({}, {});
  let cat = await openCat();
  await g.host.act('setMode', { id: 'team' });
  await next(g.host, '出題');
  await next(g.host, '開始');
  await w.tick(3200);
  await g.ann.act('c24Buzz');
  await cat.sees('你的隊第 1 個想到');
  await count(cat, '[data-act=c24Buzz]', 0);
  await g.bob.act('c24Buzz');
  await g.bob.sees('你的隊第 2 個想到');
  // 同隊兩筆都寫進去：先到的算
  await w.edit((d) => {
    const b = d.rooms.PARTY2.play.c24.buzz[1];
    b.cat = { p: 'p3', at: b.ann.at - 1 };
  });
  for (const d of [g.tv, g.host, g.ann]) await count(d, '.c24-order li', 2);
  await g.tv.sees('紅隊', '凱西', '藍隊');
  await g.tv.notSees('小安');
  await w.snap('分隊排名');
  await next(g.host, '公布解答');
  await winner(g.host, 't:t0');
  await next(g.host, '下一題');
  await w.edit((d) => delete d.rooms.PARTY2.players.p2.team);
  await next(g.host, '開始');
  await w.tick(3200);
  await g.bob.sees('你還沒有隊伍');
  await count(g.bob, '[data-act=c24Buzz]', 0);
  await w.snap('沒分到隊');

  // 只讓小隊長
  g = await again({}, { caps: true });
  cat = await openCat();
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await next(g.host, '出題');
  await next(g.host, '開始');
  await w.tick(3200);
  await cat.sees('這一場由小隊長小安按');
  await count(cat, '[data-act=c24Buzz]', 0);
  await w.snap('只讓小隊長');
  await g.bob.act('c24Buzz');
  await g.ann.act('c24Buzz');
  await cat.sees('你的隊第 2 個想到');
  await next(g.host, '公布解答');
  await winner(g.host, 't:t1');

  // 主持人也玩：翻開前看不到數字，整局都用主持列
  g = await again({}, { plays: true });
  const { host } = g;
  await next(host, '出題');
  await host.sees('題目好了，按「開始」');
  await host.notSees(g.play().d.split('').join(' '));
  await count(host, '[data-act=c24Peek]', 0);
  await next(host, '開始');
  await count(host, '.host-bar .next .go:disabled', 1);
  await w.tick(3200);
  await w.snap('主持人也玩');
  await host.act('c24Buzz');
  await host.sees('第 1 個想到');
  await host.notSees('全部解答');
  await host.act('sheet', { id: 'more' });
  await host.notSees('看解答', '全部解答');
  await shut(host);
  await next(host, '公布解答');
  await more(host, 'score');
  await winner(host, 'p:p3');
  await shut(host);
  await next(host, '下一題');
  await next(host, '開始');
  await w.tick(3200);
  await host.sees('想到了');

  // 沒電視
  g = await again({}, { noTv: true, solo: true });
  await next(g.host, '出題');
  await next(g.host, '開始');
  await w.tick(3200);
  await g.ann.act('c24Buzz');
  await next(g.host, '公布解答');
  await g.bob.sees('全部解答');
  await winner(g.host, 'p:p1');
  await next(g.host, '下一題');

  // 沒電視：聲音從主持人手機出；按過的手機換了名字也不能再按
  const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join());
  const same = (got, ok, what) => {
    if (got !== ok) throw new Error(`${what}：要「${ok}」，現在是「${got}」`);
  };
  for (const noTv of [true, false]) {
    g = await again({}, { noTv, solo: true });
    if (noTv) await g.host.tap('#sound');
    const out = noTv ? g.host : g.tv;
    await next(g.host, '出題');
    await next(g.host, '開始');
    await heard(out);
    await w.tick(3200);
    same(await heard(out), 'tap.mp3,tap.mp3,whoosh.mp3', '倒數的聲音');
    await g.ann.act('c24Buzz');
    await w.tick(300);
    same(await heard(out), 'ding.mp3', '第一個想到');
    await w.edit((d) => {
      const p = d.rooms.PARTY2.players;
      delete p.p1.by;
      Object.assign(p.p3, { by: 'ann', av: 'EggBoy' });
    });
    await g.ann.tap('[data-tab=game]');
    await g.ann.sees('這支手機按過了');
    await count(g.ann, '[data-act=c24Buzz]', 0);
    if (noTv) {
      await g.host.page.reload();
      await w.tick(1000);
      await g.host.tap('[data-tab=game]');
      await w.tick(500);
      same(/whoosh|ding/.test(await heard(g.host)), false, '重新整理補播');
    }
    await next(g.host, '公布解答');
    await w.tick(300);
    same(await heard(out), 'sparkle.mp3', '公布的聲音');
    same(await heard(g.bob), '', '玩家手機安靜');
    if (!noTv) same(await heard(g.host), '', '有電視時主持人手機安靜');
  }
};
