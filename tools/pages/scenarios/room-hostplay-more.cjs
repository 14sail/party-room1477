// 主持人＋玩家的面板：更多、我、問號；選名字、不玩了、重新整理、兩位主持人（ISSUES.md FE-25）
const { ROOM, INVITE, seed, user, LINK, openHost, openPlayer, startGame, more, shut } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const count = (d, sel) => d.page.locator(sel).count();

// 小手機上主持列不能長高，不然會蓋住棋盤和欄位
async function barFits(d, max) {
  await d.page.setViewportSize({ width: 375, height: 667 });
  const h = await d.page.locator('.host-bar').evaluate((b) => b.offsetHeight);
  must(h <= max, `主持列高 ${h}px，超過 ${max}px`);
  await d.page.setViewportSize({ width: 390, height: 844 });
}

module.exports = async (w) => {
  const again = async () => {
    await w.close();
    w.devices = [];
  };
  // 勾下場玩：同一頁選名字、選形象，接著是遊戲清單
  seed(w, { lineup: { 0: 'a:stop', 1: 'l:ox' } });
  const room = () => w.db.data.rooms[ROOM];
  let host = await openHost(w);
  const ann = await openPlayer(w, 'ann');
  await host.tap('[data-tab=game]');
  await host.act('sheet', { id: 'help' }); // 只主持也有問號
  await host.sees('按遊戲旁的「開始」');
  await shut(host);
  must(!(await count(host, '.me-btn')), '只主持不該有「我」');
  await host.tap('[data-tab=setup]');
  await host.page.click('label:has([data-act-change=play])');
  await w.tick(100);
  await host.sees('你是誰？', '這場的遊戲');
  must((await host.page.locator('.tab').count()) === 3, '「我」分頁還在');
  // 還沒選名字也能開遊戲
  await host.act('startGame', { id: 'a:stop' });
  await host.sees('你是誰？', '按停！');
  await host.act('iam', { id: 'p3' });
  await host.sees('主持人', '更多');
  await host.notSees('選一個形象'); // 遊戲開著就不擋
  await w.snap('下場玩');
  // 玩法說明收成一行，展開後別人那邊有動靜也不收；主持列平常一排
  await host.notSees('最接近的人贏');
  await host.act('linesToggle');
  await w.edit((d) => (d.rooms[ROOM].players.p4.n = 'Dave'));
  await host.sees('最接近的人贏');
  await barFits(host, 70);

  // 「我」：換形象、換名字、關掉的三種方式
  await host.tap('.me-btn');
  await host.sees('凱西', '我的隊', '不玩了');
  await host.act('avOpen');
  await host.act('setAv', { id: 'EggBoy' });
  await host.act('avDone');
  await host.act('nameOpen');
  await host.act('nameClose');
  await host.act('nameOpen');
  await host.act('iam', { id: 'p4' });
  must(room().players.p4.by === 'host' && !room().players.p3.by, '換名字沒換到');
  await w.snap('我');
  await host.page.keyboard.press('Escape');
  await w.tick(100);
  must(!(await count(host, '.sheet')), 'Esc 沒有收起來');
  await host.tap('.me-btn');
  await host.page.mouse.click(100, 60);
  await w.tick(100);
  must(!(await count(host, '.sheet')), '點外面沒有收起來');

  // 「更多」：一次只開一段；別人那邊有動靜也不收、不捲走、不清掉打到一半的字
  await more(host, 'score');
  await host.act('sheetSec', { id: 'tv' });
  must((await count(host, '.sec-body')) === 1, '「更多」同時開了兩段');
  await host.act('sheetSec', { id: 'score' });
  await host.page.setViewportSize({ width: 375, height: 420 });
  await host.type('[data-draft=many]', '30');
  await w.edit((d) => (d.rooms[ROOM].players.p1.n = '新名字'));
  must((await host.page.inputValue('[data-draft=many]')) === '30', '打到一半的字不見了');
  await host.page.evaluate(() => {
    document.activeElement.blur();
    document.querySelector('.sheet-body').scrollTop = 60;
  });
  await w.tick(200);
  await w.edit((d) => (d.rooms[ROOM].players.p2.n = '另一個'));
  const now = await host.page.evaluate(() => [
    document.querySelector('.sheet-body').scrollTop,
    document.querySelector('[data-draft=many]').value,
  ]);
  must(now.join() === '60,30', `面板重畫後位置或字跑掉：${now}`);
  await host.page.setViewportSize({ width: 390, height: 844 });
  await host.sees('新名字', '另一個');
  await w.snap('更多');
  await host.tap('[data-act=sheetClose].sheet-x');

  // 重新整理：同一頁接著主持
  await host.act('stpStart');
  await w.tick(3300);
  await host.page.reload();
  await w.tick(500);
  await host.tap('[data-tab=game]');
  await host.act('stpHit');
  await host.act('stpOpen');
  await host.act('winScore', { d: 50 });
  await host.page.reload();
  await w.tick(500);
  await host.tap('[data-tab=game]');
  await host.sees('已加 +50');
  await barFits(host, 124); // 出結果兩排
  must(!(await count(host, '[data-act=winScore]')), '重新整理後又能加一次');
  // 同一局再從「更多」加給別人：主持列還是認得第一次，復原只退那一次
  await more(host, 'score');
  await host.act('scoreTo', { d: 'p' });
  await host.act('pick', { id: 'p:p1' });
  await host.act('scoreMany', { d: 100 });
  await host.sees('已加 +50');
  await host.sure('undoWin');
  const left = Object.values(room().log);
  must(left.length === 1 && left[0].to === 'p1', `復原退錯了：${JSON.stringify(left)}`);
  await host.act('winScore', { d: 50 });

  // 中途不玩了：馬上變成只主持
  await host.tap('.me-btn');
  await host.sure('quitPlay');
  must(!(await count(host, '.host-bar,.sheet,.me-btn')) && (await count(host, '.next.big')), '不玩了，畫面沒換回來');
  await host.sure('endGame');

  // 自己新增的實體遊戲：說明一直看得到，主持列直接加分
  await host.tap('[data-tab=setup]');
  await host.page.click('label:has([data-act-change=play])');
  await w.tick(100);
  await host.act('iam', { id: 'p3' });
  await host.act('avDone');
  await host.act('startGame', { id: 'l:ox' });
  await host.sees('兩隊各拿三個圈或叉');
  await host.tap('.next .go');
  await host.sees('給個人');
  await shut(host);
  await ann.sees('兩隊各拿三個圈或叉');
  await more(host, 'tv');
  await host.act('fcGo', { id: 'game' });
  await host.act('watch'); // 投影預覽蓋在面板上，關掉後面板還在
  must(await count(host, '#focus .fc-page'), '沒有預覽');
  await host.page.keyboard.press('Escape');
  await w.tick(100);
  must((await count(host, '.sheet')) && !(await count(host, '#focus .fc-page')), 'Esc 應該先關預覽');
  await host.sure('endGame');
  await host.sees('這場的遊戲');

  // 兩位主持人：另一位加過分，這裡就不能再加；另一位結束遊戲，面板自己收
  await again();
  const g = await startGame(
    w,
    'stop',
    { hosts: { host: { token: INVITE, t: w.time, play: true }, boss2: { token: INVITE, t: w.time, play: false } } },
    { plays: true },
  );
  ({ host } = g);
  const two = await w.open('boss2', LINK, { user: user('boss2') });
  await two.tap('[data-tab=game]');
  await host.act('stpStart');
  await w.tick(3300);
  await host.act('stpHit');
  await two.act('stpOpen'); // 只主持的人不用按兩下
  must(g.play().open, '只主持的人要按兩下');
  await host.sees('凱西 贏');
  await two.act('scoreTo', { d: 'p' });
  await two.act('scoreMany', { d: 100 });
  await host.sees('已加 +100');
  await more(host, 'score');
  await two.sure('endGame');
  must(!(await count(host, '.sheet,.host-bar')), '遊戲結束了，面板還開著');
  await w.snap('兩位主持人');
};
