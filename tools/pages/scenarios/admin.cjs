// 管理入口：登入、開房、發連結、換入場碼、藏遊戲、遊戲庫、重置、刪除
module.exports = async (w) => {
  w.accounts = {
    'boss@party.test': { uid: 'boss', password: 'right-pw' },
    'guest@party.test': { uid: 'guest', password: 'right-pw' },
  };
  w.db.data = { admins: { boss: true } };

  const a = await w.open('admin', 'admin-game.html');
  await w.snap('登入');
  await a.act('authMode', { d: 'new' });
  await w.snap('建帳號');
  await a.act('authMode', { d: 'in' });
  await a.act('authMode', { d: 'reset' });
  await w.snap('忘記密碼');
  await a.act('authMode', { d: 'in' });
  await a.type('#f-email', 'boss@party.test');
  // 真的登入要等網路：回覆比「離開輸入框就重畫」慢的時候，打錯一次也要能再試（ISSUES.md FE-15）
  await a.type('#f-pw', 'wrong');
  await a.page.evaluate(() => (document.querySelector('#f-pw').same = true));
  let reply;
  w.authGate = new Promise((r) => (reply = r));
  await a.tap('登入');
  await w.tick(500);
  reply();
  w.authGate = null;
  await w.tick(100);
  await a.sees('帳號或密碼不對');
  w.expectProblem(/signIn error/);
  if ((await a.page.inputValue('#f-pw')) !== 'wrong') throw new Error('打錯之後密碼被清空了');
  await a.setOnline(false);
  await a.setOnline(true);
  if (!(await a.page.evaluate(() => document.querySelector('#f-pw').same)))
    throw new Error('登入表單被換掉了，手機的密碼管理會搞混');
  await a.type('#f-pw', 'right-pw');
  await a.tap('登入');
  await a.sees('還沒有房間');
  await w.snap('沒有房間');

  await a.act('newRoom');
  await a.type('#f-rname', '尾牙 <測試>');
  await w.snap('開新房間');
  await a.tap('開房間');
  await a.sees('尾牙 <測試>', '玩家入口');
  await w.snap('新房間');
  const code = Object.keys(w.db.data.rooms)[0];
  const key = w.db.data.roomKeys[code];
  await a.sure('rekey');
  if (w.db.data.roomKeys[code] === key) throw new Error('入場碼沒有換');
  // 入場碼不見了：補一組，一按就有
  await w.edit((d) => delete d.roomKeys[code]);
  await a.sees('讀不到入場碼');
  await a.tap('補一組入場碼');
  if (!w.db.data.roomKeys[code]) throw new Error('補一組入場碼按了沒反應');
  await a.act('invite');
  await a.sees('主持人連結');
  await a.page.click('label:has([data-gift])');
  await w.tick(100);
  await a.page.click('label:has([data-see="a:c4"])');
  await w.tick(100);
  if (w.db.data.rooms[code].info.hide !== 'a:c4') throw new Error('藏遊戲沒存到');
  // 角色：預設都沒勾，勾了就存，全部取消就沒有這欄
  const chars = () => w.db.data.rooms[code].info.chars;
  const ticked = () => a.page.locator('[data-char]:checked').count();
  const tick = async (k) => {
    await a.page.click(`label:has([data-char=${k}])`);
    await w.tick(100);
  };
  if ((await a.page.locator('[data-char]').count()) !== 13 || (await ticked()))
    throw new Error('角色預設要 13 位都沒勾');
  await tick('mei');
  await tick('lin');
  if (chars() !== 'mei,lin' || (await ticked()) !== 2) throw new Error('勾的角色沒存對：' + chars());
  await a.sees('2 / 13');
  await w.snap('勾角色');
  await tick('lin');
  await tick('mei');
  if (chars() !== undefined || (await ticked())) throw new Error('角色全部取消後還留著：' + chars());
  // 網路慢，前一格還沒存好就連勾；同時別的管理者也勾了一位
  const handle = w.handle;
  let open;
  const slow = new Promise((r) => (open = r));
  w.handle = async (...a) => {
    if (a[1] === 'swap') await slow;
    return handle.apply(w, a);
  };
  for (const k of ['lin', 'mei', 'tong']) await tick(k);
  w.db.data.rooms[code].info.chars = 'di'; // 這台畫面還沒收到
  w.handle = handle;
  open();
  await w.tick(500);
  if ((chars() || '').split(',').sort().join() !== 'di,lin,mei,tong' || (await ticked()) !== 4)
    throw new Error('連續勾有漏存或蓋掉別人的：' + chars());
  for (const k of ['lin', 'mei', 'tong', 'di']) await tick(k);
  await a.setOnline(false);
  await tick('di');
  if (chars() !== undefined || (await ticked())) throw new Error('沒存成功的角色要還原成沒勾');
  await a.setOnline(true);
  await w.edit((d) => {
    d.rooms[code].hosts = { h1: { t: w.time, play: true } };
    d.hostClaims = { [code]: { h1: 'x'.repeat(16), h2: 'x'.repeat(16) } };
    d.rooms[code].players = { p1: { n: '小安', o: 1, by: 'h1' } };
    d.rooms[code].log = { l1: { to: 'p1', k: 'p', d: 100, at: w.time } };
  });
  await a.sees('主持人 1・小安');
  await w.snap('有主持人');
  const claims = () => Object.keys((w.db.data.hostClaims || {})[code] || {}).join();
  await a.sure('revoke', { id: 'h1' });
  if (claims() !== 'h2') throw new Error('收回主持人沒有清掉他的邀請碼紀錄：' + claims());
  await a.sure('dropInvite');
  if (claims()) throw new Error('作廢後還留著邀請碼紀錄');
  await a.type('#f-ename', '春酒');
  await a.tap('[data-form=renameRoom] button');
  await a.sees('春酒');
  await a.sure('resetRoom');
  if (w.db.data.rooms[code].log) throw new Error('重置沒有清掉分數');
  await a.sure('closeRoom');
  await a.sees('已關閉');
  await w.snap('關閉的房間');
  await a.act('openRoom');
  await a.act('pick', { id: '' });
  await w.snap('房間列表');

  await a.tap('遊戲庫');
  await w.snap('空的遊戲庫');
  await a.act('samples');
  await a.act('editGame', { id: 'new' });
  await a.type('#f-gname', '大風吹');
  await a.type('#f-glines', '第一句\n第二句');
  await a.page.click('label:has([data-mode=solo])');
  await w.snap('新增遊戲');
  await a.tap('[data-form=saveGame] .go');
  await a.sees('大風吹', '個人各自玩・全隊一起');
  await w.snap('遊戲庫');
  await a.act('editGame', { id: 'sample0' });
  await a.sure('dropGame');
  await a.notSees('OOXX');
  await a.setOnline(false);
  await a.sees('連不上');
  await w.snap('斷線');
  await a.setOnline(true);

  await a.tap('房間');
  await a.act('pick', { id: code });
  await w.edit((d) => (d.hostClaims = { [code]: { h1: 'x'.repeat(16) } }));
  await a.sure('dropRoom');
  await a.sees('還沒有房間');
  if (claims()) throw new Error('刪房後還留著邀請碼紀錄');

  const g = await w.open('guest', 'admin-game.html', {
    user: { uid: 'guest', email: 'guest@party.test', isAnonymous: false },
  });
  await g.sees('這個帳號還不是管理者', 'guest@party.test');
  await w.snap('不是管理者');
  await g.act('logout');
  await g.sees('管理者登入');
};
