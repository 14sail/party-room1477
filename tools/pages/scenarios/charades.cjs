// 比手畫腳：畫面＋按鈕配對、玩一局、退回、題庫、單機、錯的代碼、斷線
module.exports = async (w) => {
  // 吉祥物看得到，而且是像素小人，不是真人角色的圖
  const mascot = async (d) => {
    const url = await d.page.locator('.frog').evaluate((e) => (e.offsetWidth ? getComputedStyle(e).backgroundImage : ''));
    if (!url.includes('/game-chars/px/') || (await d.page.locator('img').count()))
      throw new Error(`${d.name} 的吉祥物不對：${url}`);
  };
  const tv = await w.open('tv', 'charades.html', { width: 1280, height: 720 });
  await mascot(tv);
  await w.snap('首頁');
  await tv.act('asTv');
  await tv.sees('比手畫腳', '代碼');
  await mascot(tv);
  await w.snap('畫面等按鈕');
  const code = Object.keys(w.db.data.charades)[0];

  const phone = await w.open('phone', 'charades.html');
  await phone.act('asCtl');
  await phone.type('#code', 'ZZZZ');
  await phone.tap('連上');
  await phone.sees('找不到 ZZZZ');
  await w.snap('代碼打錯');
  await phone.type('#code', code.toLowerCase());
  await phone.tap('連上');
  await phone.sees('畫面已連上');
  await tv.sees('準備好了嗎');
  await phone.act('min', { v: 1 });
  await mascot(tv);
  await w.snap('配對好了');

  await phone.act('start');
  await w.snap('倒數');
  await w.tick(3200);
  await phone.act('hit', { v: 1 });
  await phone.act('hit', { v: 0 });
  await phone.act('hit', { v: 1 });
  await phone.act('undo');
  await phone.sees('答對1');
  await w.snap('進行中');
  await w.tick(50000, true);
  await w.tick(1000);
  await w.snap('最後十秒');
  await w.tick(10000);
  await phone.sees('時間到');
  await mascot(tv);
  await mascot(phone);
  await w.snap('時間到');
  await phone.act('again');

  await phone.act('bank');
  await phone.type('#own', '自己的題目 第二題');
  await w.snap('題庫');
  await phone.page.check('#only');
  await phone.act('saveBank');
  await phone.act('start');
  await w.tick(3200);
  await phone.act('end');
  await phone.act('end');
  await phone.sees('結束');
  await w.snap('提早結束');
  await phone.act('again');

  await phone.setOnline(false);
  await phone.sees('連線中斷');
  await w.snap('斷線');
  await phone.setOnline(true);

  await tv.page.mouse.move(200, 200);
  await w.tick(400);
  await tv.act('newCode');
  await phone.sees('已經關掉了');
  await w.snap('換代碼');

  const solo = await w.open('solo', 'charades.html');
  await solo.act('asCtl');
  await solo.act('solo');
  await solo.sees('沒有畫面');
  const back = await w.open('back', 'charades.html', {
    width: 1024,
    height: 768,
    store: { 'ch-role': 'tv', 'ch-code': 'ABCD' },
  });
  await w.snap('重開的畫面');
  await back.tap('.tv-gate');
  await back.sees('ABCD');
  await w.snap('單機與重開');
};
