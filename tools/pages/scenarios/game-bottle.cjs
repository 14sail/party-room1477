// 瓶步青雲：選人、改品項、抽
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'bottle');
  await g.host.type('[data-draft=items]', '水瓶 可樂、茶');
  await g.host.tap('[data-form=btItems] button');
  await g.host.act('btWho', { id: 'p2' });
  await w.snap('準備');
  await g.host.act('btSpin');
  await w.tick(3000);
  await g.tv.sees('阿寶', '可樂');
  await w.snap('抽到了');
  await endGame(w, g, ['items']);
};
