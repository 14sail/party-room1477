// 按停！：主持人自己也下場玩，在「我」那一頁也要能按（ISSUES.md FE-17）
const { startGame, INVITE } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'stop', {
    hosts: { host: { token: INVITE, t: w.time, play: true } },
    players: { p1: { n: '小安', o: 1, team: 't0', by: 'ann' }, p3: { n: '凱西', o: 3, team: 't0', by: 'host', av: 'lin' } },
  });
  await g.host.act('stpStart');
  await g.host.tap('[data-tab=me]');
  await w.tick(3500);
  await g.host.act('stpHit');
  await g.host.sees('按了！等揭曉');
  if (!g.play().hit.host) throw new Error('主持人按的沒有存進去');
};
