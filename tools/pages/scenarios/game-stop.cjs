// 按停！：設範圍、開始、按停、揭曉、再一局
const { startGame, endGame } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'stop');
  await g.host.type('[data-draft=stpLo]', '5');
  await g.host.type('[data-draft=stpHi]', '8');
  await g.host.act('stpReroll');
  await g.host.act('stpVis', { d: 'on' });
  await w.snap('準備');
  await g.host.act('stpStart');
  await w.snap('倒數');
  await w.tick(3000);
  await w.tick(4000);
  await w.snap('進行中');
  await g.ann.act('stpHit');
  await g.ann.sees('按了！等揭曉');
  await w.tick(2000);
  await g.bob.act('stpHit');
  await w.snap('都按了');
  await g.host.act('stpOpen');
  await g.tv.sees('小安', '阿寶');
  await w.snap('揭曉');
  await g.host.act('stpStart');
  await w.tick(22000);
  await g.ann.sees('時間過了');
  await w.snap('時間過了');
  await g.host.sure('stpStop');
  await endGame(w, g);
};
