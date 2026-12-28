// 瓶步青雲：選人、改品項、抽
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'bottle');
  await g.host.type('[data-draft=items]', '水瓶 可樂、茶');
  await g.host.tap('[data-form=btItems] button');
  await g.host.act('btWho', { id: 'p2' });
  await w.snap('準備');
  await g.host.act('btSpin');
  await g.ann.tap('[data-tab=game]');
  await g.ann.sees('抽選中');
  const got = ['水瓶', '可樂', '茶'][g.play().i];
  await g.ann.notSees(got); // 還在轉，手機不能先看到
  await w.tick(3000);
  await g.tv.sees('阿寶', got);
  await g.ann.sees('阿寶 推', got);
  await w.snap('抽到了');
  await endGame(w, g, ['items']);
};
