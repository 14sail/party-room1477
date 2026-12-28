// 米有那麼簡單：出題、秤重、公布
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'rice');
  await w.snap('開始');
  const input = (k, t) => '[data-app=rice][data-k=' + k + '][data-t=' + t + ']';
  for (const [k, t, v] of [
    ['q', 't0', '100'],
    ['q', 't1', '２００'],
    ['m', 't0', '130'],
    ['m', 't1', '190'],
  ])
    await g.host.type(input(k, t), v);
  if (g.play().q.t1 !== 200) throw new Error('全形數字沒轉');
  await w.snap('填好了');
  await g.host.act('rcOpen', { d: 1 });
  await w.tick(4000);
  await g.tv.sees('差 10 克', '差 30 克');
  await w.snap('公布');
  await g.host.act('rcOpen', { d: 0 });
  await g.host.sure('rcClear');
  await w.snap('清空');
  await endGame(w, g);
};
