// 我畫我猜：念題、出題、搶答、答錯換人、公布答案、全部答案
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'dg');
  await g.host.act('dgGap', { d: 1 });
  await g.host.act('dgStart');
  await w.snap('準備紙筆');
  await w.tick(8000);
  await w.snap('念題');
  await w.tick(14000);
  await g.host.sees('畫完了');
  await w.snap('畫完');
  for (let q = 1; q <= 5; q++) {
    await g.host.act('dgQ');
    if (q === 1) {
      await w.snap('出題');
      await w.tick(4500);
      await w.snap('倒數搶答');
      await w.tick(3000);
      await g.bob.act('dgBuzz');
      await g.ann.act('dgBuzz');
      await w.snap('搶到了');
      await g.bob.type('#f-dg', '亂猜的');
      await g.bob.tap('送出');
      await g.host.sees('答錯');
      await g.ann.sees('你搶到了');
      await w.snap('答錯換人');
    } else await w.tick(7500);
    await g.host.act('dgReveal');
    await g.host.sees('答案：');
  }
  await w.snap('公布答案');
  await g.host.act('dgEnd');
  await g.ann.sees('全部答案');
  await w.snap('全部答案');
  await endGame(w, g);
};
