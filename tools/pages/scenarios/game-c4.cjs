// 四子棋：人對人下到贏、隊對隊、沒輪到的手機不能下
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'c4');
  await g.host.act('c4Start');
  await g.host.sees('先選誰對誰');
  await g.host.choose('[data-draft=c4a]', 'p1');
  await g.host.choose('[data-draft=c4b]', 'p2');
  await g.host.act('c4Start');
  await g.ann.sees('輪到你了');
  await g.bob.sees('輪到 小安');
  await w.snap('開局');
  for (let i = 0; i < 3; i++) {
    await g.ann.act('c4Drop', { d: 0 });
    await g.bob.act('c4Drop', { d: 1 });
  }
  await w.snap('下到一半');
  await g.ann.tap('.c4 i:nth-child(1)'); // 直接點棋盤那一行也可以
  await g.tv.sees('小安 贏了');
  await w.snap('贏了');
  await g.host.act('setMode', { id: 'team' });
  await g.host.choose('[data-draft=c4a]', 't1');
  await g.host.choose('[data-draft=c4b]', 't0');
  await g.host.act('c4How', { d: 'cap' });
  await g.host.act('c4Start');
  await g.host.sees('兩隊都要先指定小隊長');
  await g.host.act('c4How', { d: 'turn' });
  await g.host.act('c4Start');
  await g.bob.act('c4Drop', { d: 3 });
  await g.host.act('c4Drop', { d: 3 });
  await w.snap('隊對隊');
  await g.host.sure('c4Stop');
  await endGame(w, g);
};
