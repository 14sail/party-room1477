// 檢查找到過的邊緣情況：借手機當電視、換隊、重新整理、重複加分
const { ROOM, seed, openHost, openPlayer, openTv, startGame } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const focusText = (d) => d.page.evaluate(() => document.querySelector('#focus').innerText);
const onPicks = (d) =>
  d.page.evaluate(() =>
    [...document.querySelectorAll('[data-act=pick][aria-pressed=true]')].map((x) => x.innerText.trim()).join(),
  );

module.exports = async (w) => {
  const shut = async () => {
    await w.close();
    w.devices = [];
  };
  // 沒電視、沒按過「放遊戲畫面」：借來的手機要自己走
  seed(w, { lineup: { 0: 'a:mime' } });
  w.db.data.rooms[ROOM].info.tv = false;
  let host = await openHost(w);
  const ann = await openPlayer(w, 'ann');
  await openPlayer(w, 'bob');
  const mime = () => w.db.data.rooms[ROOM].play.mime;
  await host.tap('[data-tab=game]');
  await host.act('startGame', { id: 'a:mime' });
  await host.act('mmStart');
  await host.act('mmScreen', { id: 'p1' });
  await ann.tap('.tv-gate .btn');
  await w.tick(5000);
  must((await focusText(ann)).includes('2:5'), `借來的手機沒有在走：${await focusText(ann)}`);
  await ann.page.reload();
  await w.tick(500);
  must(!mime().ready, '借來的手機重新整理後，主持人不知道要再點一次');
  await ann.tap('.tv-gate .btn');
  must(mime().ready, '再點一次沒有接上');
  // 比完改時間，計時不能復活
  await w.edit((d) => Object.assign(d.rooms[ROOM].play.mime, { st: 1000, en: null }));
  await host.act('mmLen', { d: 300 }).catch(() => {});
  must(mime().en || !mime().len, '改時間後沒有記住結束時間');
  await shut();

  // 只主持、沒有別人的手機：直接開始
  seed(w, { lineup: { 0: 'a:mime' } });
  const r = w.db.data.rooms[ROOM];
  r.info.tv = false;
  Object.values(r.players).forEach((p) => delete p.by);
  host = await openHost(w);
  await host.tap('[data-tab=game]');
  await host.act('startGame', { id: 'a:mime' });
  await host.act('mmStart');
  must(mime().st, '沒有別人的手機時開始不了');
  await shut();

  // 只有主持人自己下場：電視還是放入場 QR
  seed(w);
  const q = w.db.data.rooms[ROOM];
  Object.values(q.players).forEach((p) => delete p.by);
  q.hosts.host.play = true;
  q.players.p3.by = 'host';
  await openHost(w);
  await (await openTv(w)).sees('掃描');
  await shut();

  // 沒電視：上一個遊戲留下的計分榜不能蓋住「停！」
  let g = await startGame(w, 'c24', { lineup: { 0: 'a:c24', 1: 'a:stop' } }, { noTv: true });
  await g.host.sure('endGame');
  await g.host.act('startGame', { id: 'a:stop' });
  await g.host.act('stpStart');
  await w.tick(3300);
  await g.ann.tap('.stp-btn');
  // 玩到一半不能改隊數
  await g.host.tap('[data-tab=setup]');
  await g.host.act('teamCount', { d: 3 });
  must(Object.keys(g.room().teams).length === 2, '玩到一半還能改隊數');
  await shut();

  // 小隊長換到別隊：舊隊的小隊長要清掉
  g = await startGame(w, 'stop', {}, { caps: true });
  await g.host.tap('[data-tab=setup]');
  await g.host.act('setTeam', { id: 'p1', key: 't1' });
  must(!g.room().teams.t0.cap, '小隊長換隊了，舊隊還記著');
  await shut();

  // 主持人先選好的人不被結果蓋掉；加過分後重新整理不再幫忙選
  g = await startGame(w, 'stop');
  await g.host.act('scoreTo', { d: 'p' });
  await g.host.act('stpStart');
  await w.tick(4000);
  await g.ann.tap('.stp-btn');
  await g.host.act('pick', { id: 'p:p2' });
  await g.host.act('stpOpen');
  must((await onPicks(g.host)) === '阿寶', `先選好的人被蓋掉：${await onPicks(g.host)}`);
  // 只加給別人不算加過；加的人裡有贏家才算（FE-25）
  await g.host.act('scoreMany', { d: 50 });
  await g.host.page.reload();
  await w.tick(500);
  await g.host.tap('[data-tab=game]');
  must((await onPicks(g.host)) === '小安', `只加給阿寶，贏的小安應該還選著：${await onPicks(g.host)}`);
  await g.host.act('scoreMany', { d: 50 });
  await g.host.page.reload();
  await w.tick(500);
  await g.host.tap('[data-tab=game]');
  must(!(await onPicks(g.host)), '加過分了，重新整理又選好');
  await shut();

  // 四子棋：輪到的人換了小隊長，規則認的那支手機要跟著換
  g = await startGame(w, 'c4');
  await g.host.act('c4Start');
  const was = g.play().who;
  await w.edit((d) => {
    const x = d.rooms[ROOM].players;
    Object.values(x).forEach((p) => p.by === was && delete p.by);
  });
  await w.tick(300);
  must((g.play().who || '') !== was, '輪到的人放開名字後，who 沒有跟著換');
  await w.snap('四子棋換人');
};
