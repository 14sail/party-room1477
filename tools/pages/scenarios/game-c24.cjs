// 就你最會算：出題、倒數、搶答排名、公布解答、下一題
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'c24');
  await g.host.act('c24New');
  await g.host.act('c24New');
  await w.snap('出題');
  await g.host.act('c24Start');
  await w.snap('倒數');
  await w.tick(3200);
  await g.bob.act('c24Buzz');
  await w.tick(500);
  await g.ann.act('c24Buzz');
  await g.bob.sees('第 1 個想到');
  await g.ann.sees('第 2 個想到');
  await w.snap('想到了');
  await g.host.act('c24Peek');
  await g.host.sees('全部解答');
  await g.ann.notSees('全部解答');
  await g.host.act('c24Open');
  await g.ann.sees('全部解答');
  await w.snap('公布解答');
  await g.host.act('c24New');
  await g.host.sees('第 2 題');
  await endGame(w, g);
};
