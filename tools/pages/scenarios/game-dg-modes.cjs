// 我畫我猜的每一種情況：不分隊、分隊、只讓小隊長、主持人也玩、沒電視；整局只按「下一步」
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
    return startGame(w, 'dg', more, opt);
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
  const waits = async (host, label) => {
    const b = host.page.locator('.next .go:disabled');
    if ((await b.count()) !== 1 || (await b.innerText()) !== label) throw new Error(`下一步應該是不能按的「${label}」`);
  };
  const openCat = async () => {
    await w.edit((d) => Object.assign(d.rooms.PARTY2.players.p3, { by: 'cat', av: 'EggBoy' }));
    const cat = await openPlayer(w, 'cat');
    await cat.tap('[data-tab=game]');
    return cat;
  };
  // 這一題的正確答案
  const answer = (g) =>
    g.ann.page.evaluate(async (s) => {
      const q = await import('/test/games/dg/quiz.js');
      return q.qAns(s, q.qs(s)[s.qi]);
    }, g.play());
  const reply = async (d, text) => {
    await d.type('#f-dg', text);
    await d.tap('送出');
  };
  // 開始念題到畫完
  const read = async (host) => {
    await host.act('dgGap', { d: 1 });
    await next(host, '開始念題');
    await waits(host, '準備');
    await w.tick(6000);
    await waits(host, '念題中');
    await w.tick(15500);
  };
  const ask = async (host, n) => {
    await next(host, `出第 ${n} 題`);
    await waits(host, '念題中');
    await w.tick(4500);
    await waits(host, '倒數中');
    await w.tick(3000);
  };
  const finish = async (g, from) => {
    for (let n = from; n <= 5; n++) {
      await ask(g.host, n);
      await next(g.host, '公布答案');
      // 下場玩、自己還沒搶：要按兩下
      if (await g.host.page.locator('.next .go.warn').count()) await next(g.host, '你還沒搶，確定？');
    }
    await next(g.host, '公布全部答案');
    await g.ann.sees('全部答案');
  };

  // 不分隊：答錯換下一個人，答對的先選好；主持人可以看答案，換題自動藏回去
  let g = await startGame(w, 'dg', {}, { solo: true });
  await read(g.host);
  await ask(g.host, 1);
  await g.host.notSees('答案：');
  await g.host.act('dgPeek');
  await g.host.sees('答案：' + (await answer(g)));
  await g.ann.notSees('答案：');
  await w.snap('看答案');
  await w.edit((d) => (d.rooms.PARTY2.hosts.host.play = true));
  await g.host.notSees('答案：', '看答案', '藏起答案');
  await w.edit((d) => (d.rooms.PARTY2.hosts.host.play = false));
  await g.bob.act('dgBuzz');
  await g.ann.act('dgBuzz');
  await reply(g.bob, '亂猜的');
  await g.bob.notSees('你的隊');
  await reply(g.ann, await answer(g));
  await winner(g.host, 'p:p1');
  await ask(g.host, 2);
  await g.host.sees('看答案');
  await g.host.notSees('答案：');
  await next(g.host, '公布答案');
  await winner(g.host, '');
  await finish(g, 3);
  await next(g.host, '再一局');
  await endGame(w, g);

  // 分隊：一隊一次機會，答錯換別隊
  g = await again({}, {});
  let cat = await openCat();
  await g.host.act('setMode', { id: 'team' });
  await read(g.host);
  await ask(g.host, 1);
  await cat.act('dgBuzz');
  await g.ann.sees('凱西 搶到了');
  await count(g.ann, '[data-act=dgBuzz]', 0);
  await g.bob.act('dgBuzz');
  // 隊友幾乎同時按、也寫進去了：不算
  await w.edit((d) => {
    const b = d.rooms.PARTY2.play.dg.buzz[0];
    b.ann = { p: 'p1', at: b.cat.at + 1 };
  });
  await count(g.tv, '.dg-res li', 2);
  await g.tv.sees('紅隊 凱西 搶到了');
  await w.snap('分隊搶答');
  await reply(cat, '亂猜的');
  for (const d of [g.ann, cat]) {
    await d.sees('你的隊這題不能再答');
    await count(d, '[data-act=dgBuzz], #f-dg', 0);
  }
  await g.tv.sees('藍隊 阿寶 搶到了');
  await w.snap('分隊答錯換隊');
  await reply(g.bob, await answer(g));
  await winner(g.host, 't:t1');
  await count(g.tv, '#focus button', 0);
  await w.snap('分隊答對');
  await ask(g.host, 2);
  await w.edit((d) => delete d.rooms.PARTY2.players.p2.team);
  await g.bob.sees('你還沒有隊伍');
  await count(g.bob, '[data-act=dgBuzz]', 0);
  await next(g.host, '公布答案');
  await finish(g, 3);

  // 只讓小隊長
  g = await again({}, { caps: true });
  cat = await openCat();
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await read(g.host);
  await ask(g.host, 1);
  await cat.sees('這一場由小隊長小安按');
  await count(cat, '[data-act=dgBuzz]', 0);
  await w.snap('只讓小隊長');
  await g.ann.act('dgBuzz');
  await cat.sees('小安 搶到了');
  await reply(g.ann, await answer(g));
  await winner(g.host, 't:t0');

  // 主持人也玩、沒電視：主持列走完，自己搶答，也由他的手機念題
  g = await again({}, { plays: true, noTv: true });
  const { host } = g;
  await host.tap('#sound');
  await read(host);
  await g.ann.notSees('聽電視念');
  const heard = await host.page.evaluate(() => window.__heard.filter((t) => t.startsWith('念「')).length);
  if (heard < 17) throw new Error('主持人的手機只念了 ' + heard + ' 句');
  await host.page.evaluate(() => (window.__heard.length = 0));
  await count(host, '.host-bar', 1);
  await ask(host, 1);
  // 沒電視：倒數、鈴聲、搶到、答對都從主持人手機出，各一次
  const rang = () => host.page.evaluate(() => window.__heard.filter((x) => x.endsWith('.mp3')).join());
  if ((await rang()) !== 'tap.mp3,tap.mp3,tap.mp3,bell.mp3') throw new Error('倒數和鈴聲不對：' + (await rang()));
  await w.snap('主持人也玩');
  await host.act('dgBuzz');
  await host.notSees('答案：', '看答案');
  await host.act('sheet', { id: 'more' });
  await host.notSees('答案：', '看答案');
  await shut(host);
  await reply(host, await answer(g));
  await host.sees('答對');
  if ((await rang()) !== 'ding.mp3,fanfare.mp3') throw new Error('搶到、答對的聲音不對');
  await more(host, 'score');
  await winner(host, 'p:p3');
  await shut(host);
  await finish(g, 2);
  await next(host, '再一局');
  await waits(host, '準備');

  // 沒電視
  g = await again({}, { noTv: true, solo: true });
  await read(g.host);
  await g.ann.sees('畫完了');
  await finish(g, 1);
};
