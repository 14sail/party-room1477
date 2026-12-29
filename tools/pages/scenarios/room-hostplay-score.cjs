// 主持人＋玩家：直接加分不加錯人、不重複加；會結束這一輪的按鈕不會被連點按到（ISSUES.md FE-25）
const { ROOM, INVITE, LINK, user, startGame, more } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

module.exports = async (w) => {
  let g;
  const again = async (id, extra = {}, opt = {}) => {
    await w.close();
    w.devices = [];
    g = await startGame(w, id, extra, { plays: true, solo: true, ...opt });
  };
  const row = () =>
    g.host.page.evaluate(() => {
      const r = document.querySelector('.win-row');
      return r ? r.innerText.replace(/\s+/g, ' ').trim() : '';
    });
  const logs = () =>
    Object.values(g.room().log || {})
      .map((l) => `${l.to}${l.d > 0 ? '+' : ''}${l.d}`)
      .sort()
      .join(' ');
  const is = async (r, l, what) =>
    must((await row()) === r && logs() === l, `${what}：主持列「${await row()}」、紀錄「${logs()}」`);
  const stopEnd = async () => {
    await g.host.act('stpStart');
    await w.tick(3500);
    await g.host.act('stpHit');
    await g.host.act('stpOpen');
  };
  const twoHosts = {
    hosts: { host: { token: INVITE, t: w.time, play: true }, boss2: { token: INVITE, t: w.time, play: false } },
  };

  // 主持列只給贏家：先前點過別人、加給別人、扣別人，都不影響
  await again('stop');
  await more(g.host, 'score');
  await g.host.act('pick', { id: 'p:p1' });
  await g.host.tap('.sheet-x');
  await stopEnd();
  await is('凱西 贏 +50 +100', '', '玩之前點過小安');
  await more(g.host, 'score');
  await g.host.act('scoreMany', { d: 50 }); // 加給先點好的小安，不是贏家
  await is('凱西 贏 +50 +100', 'p1+50', '先加給別人');
  await g.host.tap('[data-tab=score]');
  await g.host.act('row', { id: 'p:p3' });
  await g.host.act('score', { id: 'p3', d: -50 });
  await g.host.tap('[data-tab=game]');
  await is('凱西 贏 +50 +100', 'p1+50 p3-50', '扣贏家的分不算加過');
  await g.host.act('winScore', { d: 50 });
  await more(g.host, 'score');
  await g.host.act('pick', { id: 'p:p2' });
  await g.host.tap('.sheet-x');
  await g.host.sure('undoWin');
  await is('凱西 贏 +50 +100', 'p1+50 p3-50', '點了別人再復原');
  // 計分榜的復原也要放開，馬上能再加
  await g.host.act('winScore', { d: 100 });
  await g.host.tap('[data-tab=score]');
  await g.host.sure('undo');
  await g.host.tap('[data-tab=game]');
  await g.host.act('winScore', { d: 50 });
  await is('凱西 已加 +50 復原', 'p1+50 p3+50 p3-50', '計分榜復原後再加');

  // 焦點：加完在復原，復原完在下一步
  const focus = () => g.host.page.evaluate(() => document.activeElement.dataset.act || document.activeElement.tagName);
  await g.host.sure('undoWin');
  must((await focus()) === 'stpStart', `復原後焦點在 ${await focus()}`);
  await g.host.act('winScore', { d: 50 });
  must((await focus()) === 'undoWin', `加分後焦點在 ${await focus()}`);

  // 舊資料只記了哪一局、沒記時間：不能再直接加
  await w.edit((d) => (d.rooms[ROOM].show.set['a:stop'].paid = Object.keys(d.rooms[ROOM].show.set['a:stop'].paid)[0]));
  must((await row()) === '', '舊資料加過了還能直接加');

  // 分數寫不進去：不能顯示已加，也不能卡住
  await g.host.act('stpStart');
  await w.tick(3500);
  await g.host.act('stpHit');
  await g.host.act('stpOpen');
  const before = logs();
  const { handle } = w;
  w.handle = (d, op, a) =>
    op === 'write' && Object.keys(a).some((k) => k.includes('/log/'))
      ? { error: 'PERMISSION_DENIED', code: 'PERMISSION_DENIED' }
      : handle.call(w, d, op, a);
  await g.host.act('winScore', { d: 50 });
  w.handle = handle;
  w.expectProblem(/save error/);
  await is('凱西 贏 +50 +100', before, '分數沒寫進去');
  await g.host.act('winScore', { d: 50 });
  await is('凱西 已加 +50 復原', [...before.split(' '), 'p3+50'].sort().join(' '), '沒寫進去後再按');

  // 斷線按「結束遊戲」：沒存成，面板留著
  await g.host.act('sheet', { id: 'more' });
  await g.host.setOnline(false);
  await g.host.sure('endGame');
  must(await g.host.page.locator('.sheet').count(), '斷線時面板收掉了');
  await g.host.setOnline(true);
  await g.host.sure('endGame');
  must(!(g.room().show || {}).cur && !(await g.host.page.locator('.sheet').count()), '連回來結束不了');

  // 兩位主持人同時按（資料還沒傳到對方）：只成功一次，復原後能再加
  await again('stop', twoHosts);
  const two = await w.open('boss2', LINK, { user: user('boss2') });
  await two.tap('[data-tab=game]');
  await stopEnd();
  const { publish } = w;
  w.publish = async () => {};
  await g.host.page.evaluate(() => document.querySelector('[data-act=winScore]').click());
  await two.page.evaluate(() => document.querySelector('[data-act=scoreMany][data-d="100"]').click());
  await w.tick(100);
  w.publish = publish;
  await w.publish();
  await w.tick(300);
  must(logs() === 'p3+50' || logs() === 'p3+100', `同時按，紀錄變成「${logs()}」`);
  await g.host.sure('undoWin');
  await is('凱西 贏 +50 +100', '', '同時按後復原');
  await g.host.act('winScore', { d: 50 });
  await is('凱西 已加 +50 復原', 'p3+50', '復原後再加');

  // 別台裝置讓按鈕換掉：手指馬上按下去不算（兩種主持人都是）
  const press = (d) => d.page.evaluate(() => document.querySelector('.next .go').click());
  await g.host.act('stpStart');
  await w.tick(4000);
  const { st } = g.play();
  await g.host.act('stpHit');
  await two.act('stpOpen');
  await press(g.host);
  await w.tick(300);
  must(g.play().st === st, '另一位剛揭曉，這裡按到「再一局」');
  await w.tick(600);
  await press(g.host);
  await w.tick(300);
  must(g.play().st !== st, '過一下還是不能按');
  await w.tick(4000);
  const st2 = g.play().st;
  await g.host.act('stpHit');
  await g.host.act('stpOpen');
  await press(two);
  await w.tick(300);
  must(g.play().st === st2, '只主持的那台也要擋');

  // 手忙腳亂：回上一回合，加過的還是加過
  await again('mime', {}, { solo: false });
  const turn = async (n) => {
    await g.host.act('mmStart');
    await w.tick(3300);
    if (n) await g.host.act('mmRight');
    await more(g.host, 'game');
    await g.host.sure('mmEnd');
    await w.tick(1500);
  };
  for (let r = 0; r < 2; r++) {
    await turn(1);
    await g.host.act('mmNext');
    await turn(0);
    await g.host.act('winScore', { d: 50 });
    if (!r) await g.host.act('mmRound', { d: 1 });
  }
  await more(g.host, 'game');
  await g.host.act('mmRound', { d: -1 });
  await is('紅隊 已加 +50 復原', 't0+50 t0+50', '回上一回合');

  // 米有那麼簡單：收起再公布是同一個結果；數字改了要先退掉；再一局同樣數字是新的
  await again('rice');
  const nums = async (m1) => {
    for (const [k, t, v] of [
      ['q', 'p1', 100],
      ['q', 'p3', 100],
      ['m', 'p1', m1],
      ['m', 'p3', 101],
    ])
      await g.host.type(`[data-app=rice][data-k=${k}][data-t=${t}]`, String(v));
    await g.host.act('rcOpen');
    await w.tick(4000);
  };
  await g.host.act('rcPick', { id: 'p1' });
  await g.host.act('rcPick', { id: 'p3' });
  await nums(130);
  await g.host.act('winScore', { d: 50 });
  await g.host.act('rcHide');
  await g.host.act('rcOpen');
  await w.tick(4000);
  await is('凱西 已加 +50 復原', 'p3+50', '收起再公布');
  await g.host.act('rcHide');
  await nums(100);
  await is('凱西 已加過分 復原', 'p3+50', '數字改了，前面加過');
  await more(g.host, 'score');
  await g.host.sees('已加過分：凱西 +50');
  await g.host.tap('.sheet-x');
  await g.host.sure('undoWin');
  await is('小安 贏 +50 +100', '', '退掉後給新的贏家');
  await g.host.act('winScore', { d: 50 });
  await g.host.act('rcNew');
  await nums(100);
  await is('小安 贏 +50 +100', 'p1+50', '再一局同樣數字');

  // 我畫我猜：排在別人後面也要按兩下；問的話換了重新算
  await again('dg');
  await g.host.act('dgStart');
  await w.tick(60000, true);
  await w.tick(500);
  await g.host.act('dgQ');
  await w.tick(8000);
  await g.host.act('dgReveal');
  await g.host.sees('你還沒搶，確定？');
  await w.tick(500);
  await g.host.act('dgBuzz');
  await g.host.act('dgReveal');
  await g.host.sees('你還沒答，確定？');
  must(!g.play().rv, '問的話換了，按一下就公布');
  await w.tick(5200);
  await g.host.act('dgReveal');
  await w.tick(500);
  await g.host.act('dgReveal');
  must(g.play().rv, '按兩下沒有公布');
  await g.host.act('dgQ');
  await w.tick(8000);
  await g.ann.act('dgBuzz');
  await g.host.act('dgBuzz');
  await g.host.act('dgReveal');
  await g.host.sees('你還沒答，確定？');
  // 剛好有人答對，按鈕變成「出第 3 題」：第二下不能跳題
  await w.tick(500);
  const { qi } = g.play();
  const ans = await g.host.page.evaluate(async (s) => {
    const q = await import('/test/games/dg/quiz.js');
    return String(q.qAns(s, q.qs(s)[s.qi]));
  }, g.play());
  await g.ann.type('#f-dg', ans);
  await g.ann.page.evaluate(() => document.querySelector('.dg-form button').click());
  await w.settle();
  await w.tick(100);
  await g.host.sees('出第 3 題');
  await press(g.host);
  await w.tick(300);
  must(g.play().qi === qi, '答對的同時按下去，跳到下一題');

  // 瓶步青雲：還在抽就不能加分
  await again('bottle');
  await g.host.act('btNext');
  await g.host.act('btSpin');
  must((await row()) === '', '還在抽就能加分');
  await w.tick(3000);
  must((await row()) === '小安 推 +50 +100', '抽到了不能加分');
  await w.snap('加分');
};
