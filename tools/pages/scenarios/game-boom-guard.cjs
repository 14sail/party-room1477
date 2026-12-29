// 轟隆隆：選單、兩位主持人、手機不見、開始和重擺同時按、被擋的提示、房間關了、連按發射、被打的那邊看到的字
const { kit } = require('./game-boom.cjs');
const { LINK, INVITE, ROOM, user, shut } = require('../room-setup.cjs');

module.exports = async (w) => {
  const k = kit(w);
  const { must, next, count } = k;
  const drafts = (d) => d.page.locator('[data-draft=bma],[data-draft=bmb]').evaluateAll((l) => l.map((s) => s.value));
  const toast = (d) => d.page.locator('#toast').innerText();
  const both = async (list, sel) => {
    await Promise.all(list.map((d) => d.page.evaluate((s) => document.querySelector(s).click(), sel)));
    await w.tick(300);
  };
  const second = async () => {
    await w.edit((d) => (d.rooms[ROOM].hosts.boss2 = { token: INVITE, t: w.time, play: false }));
    const b = await w.open('boss2', LINK, { user: user('boss2') });
    await b.tap('[data-tab=game]');
    return b;
  };
  const help = async (text) => {
    await k.g.host.act('sheet', { id: 'help' });
    const now = await k.g.host.page.locator('.help-now').innerText();
    must(now === text, `問號說「${now}」，應該是「${text}」`);
    await shut(k.g.host);
  };

  // ---- 選好的人不在了：選單改回預設的，畫面上看到誰就是開誰 ----
  let g = await k.open();
  await g.host.act('setMode', { id: 'duel' });
  await k.pick('p3', 'p2');
  await w.edit((d) => delete d.rooms[ROOM].players.p3);
  must((await drafts(g.host)).join() === ',p2', `刪掉的人還留著：${await drafts(g.host)}`);
  await next('擺船');
  await g.host.sees('先選誰對誰');
  await k.pick('p1', 'p2');
  await g.host.act('setMode', { id: 'team' });
  must((await drafts(g.host)).join() === 't0,t1', `換成隊伍玩，選單是空的：${await drafts(g.host)}`);
  await g.host.choose('[data-draft=bma]', ''); // 自己選回空的就不能開
  await g.host.page.evaluate(() => document.activeElement.blur());
  await next('擺船');
  must(!g.play().sides, '選單是空的還是開了');
  await g.host.choose('[data-draft=bma]', 't0');
  await g.host.page.evaluate(() => document.activeElement.blur());

  // ---- 誰能按看開始時定下來的，不看現在的設定；隊伍的顏色與隊名 ----
  await w.edit((d) => (d.rooms[ROOM].teams.t1.cap = 'p2'));
  await next('擺船');
  await count(g.ann, '.bm-put > .shape', 1);
  await k.ready(g.ann, g.bob);
  must(g.play().how === 'turn', '應該是輪流');
  await w.edit((d) => {
    d.rooms[ROOM].show.set['a:boom'].by = 'cap';
    d.rooms[ROOM].players.p3 = { n: '凱西', o: 3, team: 't0', by: 'cath', av: 'EggBoy' };
    d.rooms[ROOM].joined.cath = 'abcdefghij';
  });
  const cath = await w.open('cath', LINK, { user: user('cath') });
  await cath.tap('[data-tab=game]');
  await cath.sees('輪到 小安', '（紅隊）');
  await cath.notSees('由小隊長');
  await count(g.tv, '.bm-w-name', 1);
  await count(g.tv, '.bm-w-team', 0);
  await count(cath, '.bm-w-team.tc0', 1);
  await count(g.tv, '.bm-sea.s0.tc0', 1);
  await count(g.tv, '.bm-sea.s1.tc1', 1);
  // 不靠顏色也分得出是哪一隊：海底、標題、電視的隊名都有隊伍的圖形
  await count(g.tv, '.bm-sea > .shape', 2);
  await count(g.tv, '.bm-name .shape', 2);
  await count(cath, '.bm-cap > .shape', 2);
  await w.snap('隊伍');
  await k.fire(g.ann, k.cells(1)[0], true);
  await w.tick(1000);
  await g.bob.sees('被打中了！');
  await count(g.bob, '.bm-say.hurt', 1);
  for (const d of [g.host, g.ann, cath, g.tv]) {
    await d.sees('打中了！');
    await count(d, '.bm-say.hurt', 0);
  }

  // ---- 兩位主持人 ----
  g = await k.open({ solo: true });
  const b = await second();
  await b.choose('[data-draft=bma]', 'p1');
  await b.choose('[data-draft=bmb]', 'p4');
  await b.page.evaluate(() => document.activeElement.blur());
  await k.pick('p1', 'p4');
  await next('擺船');
  await g.ann.act('bmOk');
  // 同時按「好了」：成立了就不用說
  await both([g.host, b], '[data-act=bmOk]');
  must(g.play().fleet[1].ok, '沒有按到好了');
  for (const d of [g.host, b]) must(!(await toast(d)), `同時按「好了」跳出「${await toast(d)}」`);
  w.expectProblem(/PERMISSION_DENIED/);
  await next('開始');
  await k.wait();
  await g.host.sure('bmEnd');
  await b.act('setToggle'); // 出結果後設定是收起來的
  // 他之前選過的不算，一樣先後對調
  must((await drafts(b)).join() === 'p4,p1', `第二位主持人看到的是 ${await drafts(b)}`);
  await b.tap('.next .go');
  must(g.play().sides[0].id === 'p4', '再一局沒有對調');
  await b.sure('bmStop'); // 這局不算的，再開一次先後一樣
  must((await drafts(b)).join() === 'p4,p1', '取消後先後不該對調');
  await b.tap('.next .go');
  must(g.play().sides[0].id === 'p4', '取消後先後不該對調');

  // 其他寫入被擋要說：伺服器已經鎖住、這支手機還沒收到，就按了重擺
  await w.tick(2300);
  g.play().fleet[1].ok = true; // 不通知手機（小安現在是後打的）
  await g.ann.act('bmMix');
  await w.tick(500);
  must((await toast(g.ann)) === '沒有權限', '重擺被擋沒有提示');
  w.expectProblem(/PERMISSION_DENIED/);
  await g.host.act('bmOk');

  // 開始和重擺剛好同時：開始先到、重擺後到，就會少一邊的船。真的同時按，誰先到不一定，所以直接做出結果
  await next('開始');
  await k.wait();
  await w.edit((d) => delete d.rooms[ROOM].play.boom.fleet[0]);
  must(g.play().shot && !(g.play().fleet || {})[0], '沒有做出少一邊船的情況');
  for (const d of [g.host, b]) await d.sees('船不見了，按「這局不算」');
  for (const d of [g.ann, g.tv]) await d.sees('等主持人');
  await count(g.ann, '.bm-fire', 0);
  await help('船不見了，按「這局不算」');
  await w.snap('船不見了');
  await g.host.sure('bmStop');
  must(!g.play().sides, '沒有取消');

  // ---- 房間關了，自動擺船不要一直試 ----
  g = await k.open({ solo: true });
  await k.pick('p1', 'p2');
  await g.ann.setOnline(false);
  await next('擺船');
  await w.edit((d) => (d.rooms[ROOM].info.open = false));
  await g.ann.setOnline(true);
  await w.tick(5000);
  must(!(await toast(g.ann)), `房間關了還在自動擺船：${await toast(g.ann)}`);

  // ---- 手機沒回應：下場玩、只主持；連按「發射」 ----
  for (const plays of [true, false]) {
    g = await k.open({ solo: true, plays });
    await k.pick(plays ? 'p3' : 'p2', 'p1');
    await next('擺船');
    const me = plays ? g.host : g.bob;
    await me.act('bmOk');
    await w.tick(55000, true);
    await g.host.notSees('沒回應');
    await w.tick(6000, true);
    await w.tick(200);
    await g.host.sees('沒回應？到「設定」放開他');
    await g.ann.notSees('沒回應');
    await help('沒回應？到「設定」放開他');
    await g.host.tap('[data-tab=setup]');
    await g.host.sure('release', { id: 'p1' });
    await g.host.tap('[data-tab=game]');
    await g.host.notSees('沒回應');
    await g.host.act(plays ? 'bmHelp' : 'bmOk', { id: 1 });
    await g.ann.act('iam', { id: 'p1' });
    await next('開始');
    await k.wait();
    // 連按「發射」：第二下落在小張的海上，不能換大張
    const big = () => me.page.locator('.bm > .bm-cap b').innerText();
    await k.fire(me, k.cells(1, false)[0], true);
    const was = await big();
    for (let i = 0; i < 2; i++) {
      await w.tick(i ? 900 : 600); // 都過了 0.6 秒，還是不收
      await count(me, i ? '.bm-land' : '.bm-fly', 1);
      await count(me, 'button.bm-mini', 0);
      await me.page.locator('.bm-mini').click();
      must((await big()) === was, `連按發射把大張換掉了（${i ? '看結果' : '砲彈在飛'}）`);
    }
    // 剛輪到對方
    while (!(await me.page.locator('.bm-aim').count())) await w.tick(100);
    const now = await big();
    await me.act('bmFlip');
    must((await big()) === now, '剛換人就換大張了');
    await w.tick(600);
    await me.act('bmFlip');
    must((await big()) !== now, '過了 0.6 秒要可以換大張');
    await w.tick(60000, true);
    await w.tick(200);
    const text = plays ? '沒回應？到「設定」放開他' : '沒回應？你幫他打';
    await g.host.sees(text);
    await help(text);
    await w.snap('沒回應');
    if (plays) {
      await g.host.tap('[data-tab=setup]');
      await g.host.sure('release', { id: 'p1' });
      await g.host.tap('[data-tab=game]');
    }
    await k.fire(g.host, k.cells(0, false)[0]);
    await g.host.notSees('沒回應');
  }

  // 時間到的那一刻按下去也一樣
  g = await k.open({ solo: true }, { n: 8, again: 1, len: 15 });
  await k.pick('p1', 'p2');
  await next('擺船');
  await k.ready(g.ann, g.bob);
  await w.tick(14000, true);
  while (!(await g.ann.page.locator('.bm-late').count())) await w.tick(100);
  const title = () => g.ann.page.locator('.bm > .bm-cap b').innerText();
  const own = await title();
  await g.ann.act('bmFlip');
  must((await title()) === own, '時間到的那一刻換大張了');
  await w.snap('時間到');
};
