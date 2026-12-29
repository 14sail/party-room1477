// 轟隆隆（人對人）：只主持、主持人下場、沒電視、沒手機由主持人代打、限時換邊、一人一發、平手、提早結束、看不到對方的船
const { kit } = require('./game-boom.cjs');
const { openPlayer, more, shut, ROOM } = require('../room-setup.cjs');

module.exports = async (w) => {
  const k = kit(w);
  const { must, next, count } = k;

  // ---- 只主持、有電視、一人一發、10×10：主持人看得到兩邊，也可以代打 ----
  let g = await k.open({ solo: true });
  await g.host.act('bmSet', { id: 'n', d: 10 });
  await g.host.act('bmSet', { id: 'again', d: 0 });
  await k.pick('p1', 'p4');
  await next('擺船');
  // David 沒有手機：主持人的手機幫他擺，可以重擺、轉方向
  await count(g.host, '.bm-put', 1);
  await count(g.host, '.bm-put .bm-ship', 5);
  await count(g.host, '.bm-mini .bm-ship', 5); // 小安的，只能看
  await count(g.ann, '.bm-ship', 5);
  await count(g.tv, '.bm-ship', 0);
  await count(g.bob, '.bm-ship', 0); // 旁邊看的人
  must(!g.play().fleet[1].p, '主持人幫忙擺不用寫是誰');
  await g.host.act('bmMix', { id: 1 });
  await w.snap('幫忙擺船');
  await k.hidden(g.ann, 1);
  await k.hidden(g.tv, 0);
  await k.hidden(g.bob, 0);
  await k.hidden(g.host, 1, false);
  await g.host.act('bmOk', { id: 1 });
  await g.host.sees('等兩邊擺好');
  await k.ready(g.ann);
  await k.hidden(g.ann, 1);
  await k.hidden(g.tv, 1);
  await k.hidden(g.bob, 1);
  await k.hidden(g.host, 1, false);
  await k.fire(g.ann, k.cells(1)[0]);
  await g.host.sees('幫 David'); // 打中也換人
  await count(g.host, '.bm-c.hit', 1);
  await k.hidden(g.ann, 1);
  await k.fire(g.host, k.cells(0, false)[0]);
  must(g.play().shot[2].p === 'p4', '代打要記在他名下');
  await g.host.sees('等 小安 的手機打');
  await k.fire(g.host, k.cells(1, false)[0]); // 只主持的隨時可以代打
  await w.snap('代打');
  // 提早結束：比打中幾格
  await g.host.sure('bmEnd');
  for (const d of [g.host, g.ann, g.tv]) await d.sees('小安 贏了！', '打中 1 比 0 格');
  await k.picked('p:p1');
  await k.hidden(g.tv, 1); // 結束了也不露出沒沉的

  // ---- 限時：時間到馬上鎖住、換對方；都沒人打提醒主持人 ----
  g = await k.open({ solo: true, noTv: true }, { n: 8, again: 1, len: 15 });
  await g.host.tap('#sound');
  await k.pick('p1', 'p2');
  await next('擺船');
  await k.ready(g.ann, g.bob);
  await count(g.ann, '.bm-left', 1);
  await k.aim(g.ann, 0);
  await w.tick(14700, true);
  await w.tick(400);
  await count(g.ann, '.bm-fire', 0);
  await g.ann.sees('時間到，換 阿寶');
  await count(g.bob, '.bm-fire', 0); // 換手也留 3 秒
  await w.snap('時間到');
  await k.wait();
  await g.bob.sees('輪到你開砲！');
  await count(g.bob, '.bm-c.aim', 0);
  await k.fire(g.bob, k.cells(0, false)[0]);
  must(g.play().shot[1].w === 1, '超時的次數沒有寫');
  // 剛好卡在時間邊緣，規則不收：安靜恢復，不跳錯誤
  await k.aim(g.ann, k.cells(1)[0]);
  const at = g.play().shot[1].at;
  await w.tick(at + 17900 - w.time, true);
  w.time += 700; // 伺服器比手機快一點
  await g.ann.page.evaluate(() => document.querySelector('.bm-fire').click());
  await w.settle();
  must(k.shots() === 1, '超時還是打出去了');
  must(!(await g.ann.page.locator('#toast').innerText()), '超時不用跳錯誤');
  w.expectProblem(/PERMISSION_DENIED/);
  for (let i = 0; i < 6; i++) await w.tick(18000, true);
  await w.tick(300);
  await g.host.sees('暫停中');
  await g.ann.notSees('暫停中');
  await w.snap('暫停中');
  await k.wait();
  const who = (await k.canFire(g.ann)) ? g.ann : g.bob;
  await k.fire(who, k.cells(who === g.ann ? 1 : 0, false)[0]);
  await g.host.notSees('暫停中');
  // 平手：兩邊都選好，要不要加主持人決定
  await g.host.sure('bmEnd');
  await g.host.sees('平手！');
  await k.picked('p:p1,p:p2');

  // ---- 主持人下場玩、沒電視、對手沒手機 ----
  g = await k.open({ solo: true, noTv: true, plays: true }, { n: 10, again: 1, len: 0 });
  await k.pick('p3', 'p4');
  await next('擺船');
  await count(g.host, '.bm-put', 1);
  await g.host.act('bmHelp', { id: 1 });
  must(g.play().fleet[1].ok, '沒有幫他擺好');
  await k.hidden(g.host, 1);
  await k.ready(g.host);
  await k.hidden(g.host, 1);
  await k.fits(g.host);
  await k.fire(g.host, k.cells(1, false)[0]);
  await g.host.sees('幫 David');
  await k.fits(g.host);
  await k.hidden(g.host, 1);
  await more(g.host, 'game');
  await k.hidden(g.host, 1);
  await shut(g.host);
  // 連點兩下只打一發；兩支手機同時按只成立一次
  await k.aim(g.host, k.cells(0, false)[0]);
  await g.host.page.evaluate(() => {
    const b = document.querySelector('.bm-fire');
    b.click();
    b.click();
    document.querySelector('.bm-fire').click();
  });
  await w.tick(200);
  must(k.shots() === 2, `連點打了 ${k.shots()} 發`);
  await k.wait();
  // David 選了名字進來：主持人不能再幫他打，他接著打
  await w.edit((d) => Object.assign(d.rooms[ROOM], { joined: { ...d.rooms[ROOM].joined, dave: 'abcdefghij' } }));
  const dave = await openPlayer(w, 'dave');
  await dave.act('iam', { id: 'p4' });
  await dave.act('setAv', { id: 'Princess' });
  await dave.tap('[data-tab=game]');
  await k.hidden(dave, 0);
  await k.fire(g.host, k.cells(1, false)[0]);
  await count(g.host, '.bm-fire', 0);
  await dave.sees('輪到你開砲！');
  await dave.page.reload(); // 重新整理接著打，不補播舊的
  await w.tick(600);
  await dave.tap('[data-tab=game]');
  await count(dave, '.bm-fx', 0);
  await k.fire(dave, k.cells(0, false)[0]);
  await w.snap('主持人下場');
  // 不玩了：變成只主持，也能代打，但這一局玩過，還是看不到對方的船
  await g.host.tap('.me-btn');
  await g.host.sure('quitPlay');
  await g.host.sees('幫 凱西');
  await k.fire(g.host, k.cells(1)[0]);
  await k.hidden(g.host, 1);
  await g.host.sees('你玩過這局，看不到對方的船');
  // 這局不算：設定還在，先後不對調
  await g.host.sure('bmStop');
  must(Object.keys(g.play()).join() === 'cf', '沒有清乾淨');
  await next('擺船');
  must(g.play().sides[0].id === 'p3', '取消後先後不該對調');
};
