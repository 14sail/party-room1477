// 轟隆隆：這一局玩過的手機，換名字、取消下場、重新整理都看不到對方的船，但還是能操作；下一局重新算
const { kit } = require('./game-boom.cjs');
const { LINK, ROOM, user } = require('../room-setup.cjs');

module.exports = async (w) => {
  const k = kit(w);
  const { must, next, count } = k;
  const rename = async (d, pid) => {
    await d.tap('[data-tab=score]');
    await d.act('notMe');
    await d.act('iam', { id: pid });
    await w.tick(300);
    if (await d.page.locator('[data-act=setAv]').count()) await d.act('setAv'); // 沒選形象，重新整理後會停在選形象那頁
    else if (await d.page.locator('[data-act=avDone]').count()) await d.act('avDone');
    await d.tap('[data-tab=game]');
  };

  // ---- 玩家：擺船時、對戰中換成對手的名字 ----
  let g = await k.open({ solo: true });
  await k.pick('p1', 'p4');
  await next('擺船');
  await count(g.host, '.bm-put', 1); // 只主持的幫 David 擺
  await rename(g.ann, 'p4');
  await count(g.ann, '.bm-put', 0);
  await g.ann.sees('按「幫他擺好」', '你換過邊，看不到這邊的船');
  await k.hidden(g.ann, 1);
  await k.hidden(g.ann, 0, false); // 自己原本那邊照舊
  await g.ann.act('bmHelp');
  must(g.play().fleet[1].ok && g.play().fleet[1].p === 'p4', '換名字後不能幫忙擺好');
  await k.hidden(g.ann, 1);
  await w.snap('換名字');
  await rename(g.ann, 'p1');
  await g.ann.notSees('你換過邊');
  await k.ready(g.ann);
  await k.fire(g.ann, k.cells(1, false)[0]);
  await rename(g.ann, 'p4');
  await k.hidden(g.ann, 1);
  await g.ann.sees('你換過邊，看不到這邊的船', '輪到你開砲！');
  await k.fits(g.ann);
  await g.ann.page.reload();
  await w.tick(600);
  await g.ann.tap('[data-tab=game]');
  await k.hidden(g.ann, 1);
  await k.fire(g.ann, k.cells(0, false)[0]); // 還是能打
  await k.hidden(g.host, 0, false); // 一直只主持的照舊看得到兩邊
  await k.hidden(g.host, 1, false);
  await k.hidden(g.bob, 0);
  // 開打後才換成上場名字的（旁邊看的人、另一支手機、無痕視窗）：能打，兩邊的船都看不到
  await rename(g.bob, 'p1');
  await g.bob.sees('開打後才加入，看不到船');
  await k.hidden(g.bob, 0);
  await k.hidden(g.bob, 1);

  await w.edit((d) => (d.rooms[ROOM].joined.eve = d.rooms[ROOM].joined.ann));
  await g.host.tap('[data-tab=setup]');
  await g.host.sure('release', { id: 'p4' });
  await g.host.tap('[data-tab=game]');
  const eve = await w.open('eve', LINK, { user: user('eve') });
  await eve.act('iam', { id: 'p4' });
  await eve.act('setAv');
  await eve.tap('[data-tab=game]');
  await eve.sees('開打後才加入，看不到船');
  for (const s of [0, 1]) await k.hidden(eve, s);
  await eve.page.reload();
  await w.tick(600);
  await eve.tap('[data-tab=game]');
  for (const s of [0, 1]) await k.hidden(eve, s);
  await g.host.tap('[data-tab=setup]');
  await g.host.sure('release', { id: 'p4' });
  await g.host.tap('[data-tab=game]');
  await g.ann.act('iam', { id: 'p4' }); // 原本的手機拿回名字
  await w.tick(300);
  if (await g.ann.page.locator('[data-act=avDone]').count()) await g.ann.act('avDone');
  await g.ann.tap('[data-tab=game]');

  // 下一局重新算：現在是 David，就看得到 David 的船
  await g.host.sure('bmEnd');
  await next('再一局');
  must(g.play().sides[0].id === 'p4', '先後沒有對調');
  await w.tick(2300);
  await count(g.ann, '.bm-put .bm-ship', 4);
  await g.ann.notSees('你換過邊');
  await k.hidden(g.ann, 1);

  // ---- 兩邊都沒手機：crew 是空的，開打後才選名字的一樣看不到 ----
  g = await k.open({ solo: true });
  await k.pick('p3', 'p4');
  await next('擺船');
  for (const s of [0, 1]) await g.host.act('bmOk', { id: s });
  await next('開始');
  await k.wait();
  must(!g.play().crew, '兩邊都沒手機，crew 應該是空的');
  await rename(g.bob, 'p4');
  await g.bob.sees('開打後才加入，看不到船');
  for (const s of [0, 1]) await k.hidden(g.bob, s);

  // ---- 開打後手機的紀錄不見了：靠 crew 認出原本那一邊 ----
  const forget = async (d) => {
    await d.page.evaluate(() => Object.keys(localStorage).forEach((x) => x.startsWith('bm-side-') && localStorage.removeItem(x)));
    await d.page.reload();
    await w.tick(600);
    await d.tap('[data-tab=game]');
  };
  g = await k.open({ solo: true });
  await k.pick('p1', 'p2');
  await next('擺船');
  await k.ready(g.ann, g.bob);
  must(JSON.stringify(g.play().crew) === '{"ann":0,"bob":1}', `crew 不對：${JSON.stringify(g.play().crew)}`);
  await forget(g.ann);
  await k.hidden(g.ann, 0, false);
  await k.hidden(g.ann, 1);

  // ---- 擺船時點錯名字再改回來：兩邊都看過，開打後都不給看 ----
  g = await k.open({ solo: true });
  await k.pick('p3', 'p2');
  await w.edit((d) => (d.rooms[ROOM].players.p2.by = null));
  await rename(g.ann, 'p3');
  await next('擺船');
  await rename(g.ann, 'p2');
  await g.ann.sees('你換過邊，看不到這邊的船');
  await g.host.act('bmOk', { id: 0 });
  await g.ann.act('bmHelp');
  await next('開始');
  await k.wait();
  await g.ann.sees('你換過邊，看不到船');
  for (const s of [0, 1]) await k.hidden(g.ann, s);

  // ---- 主持人下場玩：開打後不玩了、紀錄也不見了 ----
  g = await k.open({ solo: true, noTv: true, plays: true });
  await k.pick('p3', 'p4');
  await next('擺船');
  for (const s of [0, 1]) await g.host.act(s ? 'bmHelp' : 'bmOk', { id: s });
  await next('開始');
  await k.wait();
  await g.host.tap('.me-btn');
  await g.host.sure('quitPlay');
  await forget(g.host);
  await k.hidden(g.host, 0, false);
  await k.hidden(g.host, 1);

  // ---- 主持人下場玩：擺船時取消下場、換成對手、勾回來 ----
  g = await k.open({ solo: true, noTv: true, plays: true });
  // 這支手機不能存東西也要能玩
  await g.host.page.evaluate(() => {
    Storage.prototype.getItem = Storage.prototype.setItem = () => {
      throw new Error('不能存');
    };
  });
  await k.pick('p3', 'p4');
  await next('擺船');
  const quit = async () => {
    await g.host.tap('.me-btn');
    await g.host.sure('quitPlay');
  };
  await quit();
  await g.host.sees('你玩過這局，看不到對方的船');
  await g.host.act('bmHelp', { id: 1 }); // David 的看不到，只能幫他擺好
  await k.hidden(g.host, 1);
  await g.host.act('bmOk', { id: 0 }); // 自己原本那邊照舊
  await next('開始');
  await k.wait();
  await k.hidden(g.host, 1);
  await k.fire(g.host, k.cells(1, false)[0]);
  await k.fire(g.host, k.cells(0, false)[0]);
  await k.hidden(g.host, 1);
  // 再下場，選對手的名字
  await g.host.tap('[data-tab=setup]');
  await g.host.page.click('label:has([data-act-change=play])');
  await w.tick(300);
  await k.hidden(g.host, 1);
  await g.host.act('iam', { id: 'p4' });
  await w.tick(300);
  if (await g.host.page.locator('[data-act=avDone]').count()) await g.host.act('avDone');
  await k.hidden(g.host, 1);
  await w.snap('主持人換成對手');

  // ---- 下場玩但沒上場：取消下場後，兩邊都看不到 ----
  g = await k.open({ solo: true, plays: true });
  await k.pick('p1', 'p2');
  await next('擺船');
  await g.ann.act('bmOk');
  await g.bob.act('bmOk');
  await quit();
  await next('開始');
  await k.wait();
  for (const s of [0, 1]) await k.hidden(g.host, s);
  await g.host.sees('你玩過這局，看不到船');
  await k.fire(g.host, k.cells(1, false)[0]); // 還是能代打
  // 結束就不用再說
  await g.host.sure('bmEnd');
  await g.host.notSees('你玩過這局');
};
