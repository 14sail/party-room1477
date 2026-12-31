// 四子棋：連點與同時按只下一手、「誰能按」看開局時定的、沒電視的聲音
const { startGame, openPlayer } = require('../room-setup.cjs');
const want = (got, ok, what) => {
  if (got !== ok) throw new Error(what + '：要 ' + ok + '，現在是 ' + got);
};
const count = (g, v) => [...g.play().b].filter((x) => x === v).length;
const press = (d, col) =>
  d.page.evaluate((c) => document.querySelector(`[data-act=c4Drop][data-d="${c}"]`).click(), col);
const toast = (d) => d.page.locator('#toast').innerText();
const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join());
const again = async (w) => {
  await w.close();
  w.devices = [];
};

module.exports = async (w) => {
  // 兩邊都沒手機，主持人連點：第二下不能變成對手的棋
  let g = await startGame(w, 'c4', {}, { solo: true });
  await g.host.choose('[data-draft=c4a]', 'p3');
  await g.host.choose('[data-draft=c4b]', 'p4');
  await g.host.act('c4Start');
  await w.tick(700);
  await press(g.host, 3);
  await w.tick(150);
  await press(g.host, 3);
  await w.tick(150);
  want(count(g, '1') + count(g, '2'), 1, '連點只算一手');
  want(await toast(g.host), '', '連點不用說話');
  await w.tick(500);
  await press(g.host, 3);
  await w.tick(100);
  want(count(g, '2'), 1, '過 0.6 秒可以下');

  // 主持人跟輪到的人同時按：只下一手，兩邊都不跳錯誤；對手馬上接著下不會被擋
  await again(w);
  g = await startGame(w, 'c4', {}, { solo: true });
  await g.host.choose('[data-draft=c4a]', 'p1');
  await g.host.choose('[data-draft=c4b]', 'p2');
  await g.host.act('c4Start');
  await w.tick(700);
  await Promise.all([press(g.ann, 3), press(g.host, 2)]);
  await w.tick(100);
  want(count(g, '1') + count(g, '2'), 1, '同時按只下一手');
  want((await toast(g.ann)) + (await toast(g.host)), '', '同時按不跳錯誤');
  await press(g.bob, 1);
  await w.tick(100);
  want(count(g, '2'), 1, '對手馬上接著下');
  // 主持人還沒收到新的棋盤就按：不能算成下一手
  const publish = w.publish;
  w.publish = async function () {
    const all = this.devices;
    this.devices = all.filter((d) => d !== g.host);
    try {
      await publish.call(this);
    } finally {
      this.devices = all;
    }
  };
  await press(g.ann, 4);
  await w.settle();
  await press(g.host, 5);
  await w.settle();
  delete w.publish;
  await w.publish();
  await w.tick(100);
  want(count(g, '1') + count(g, '2'), 3, '慢一步的不算');
  want(await toast(g.host), '', '慢一步不跳錯誤');
  // 沒網路要說
  await w.tick(3000);
  await g.bob.setOnline(false);
  await press(g.bob, 1);
  await w.tick(100);
  await g.bob.sees('沒有網路，還沒存');

  // 開局是「全隊輪流」（藍隊長剛好沒手機），中途藍隊長回來：說明照開局時的
  await again(w);
  g = await startGame(w, 'c4', {}, { caps: true });
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await w.edit((d) => delete d.rooms.PARTY2.players.p2.by);
  await g.host.act('c4Start');
  want(g.play().how, 'turn', '打法');
  await w.edit((d) => {
    const r = d.rooms.PARTY2;
    r.players.p2.by = 'bob';
    Object.assign(r.players.p3, { by: 'cat', av: 'EggBoy' });
  });
  const cat = await openPlayer(w, 'cat');
  await cat.tap('[data-tab=game]');
  await cat.notSees('這一場由小隊長');
  await press(g.ann, 0);
  await w.tick(100);
  await press(g.bob, 1);
  await w.tick(100);
  await cat.sees('輪到你了');
  await g.ann.notSees('這一場由小隊長');

  // 聲音：沒電視從主持人手機出，重新整理不補播；有電視只從電視出一次
  for (const noTv of [true, false]) {
    await again(w);
    g = await startGame(w, 'c4', {}, { solo: true, noTv });
    if (noTv) await g.host.tap('#sound');
    await g.host.choose('[data-draft=c4a]', 'p1');
    await g.host.choose('[data-draft=c4b]', 'p2');
    await g.host.act('c4Start');
    const out = noTv ? g.host : g.tv;
    await heard(out);
    for (let i = 0; i < 3; i++) {
      await press(g.ann, 0);
      await w.tick(100);
      want(await heard(out), 'tap.mp3', '下棋的聲音');
      await press(g.bob, 1);
      await w.tick(100);
      await heard(out);
    }
    await press(g.ann, 0);
    await w.tick(100);
    want(await heard(out), 'fanfare.mp3', '贏的聲音');
    want(await heard(g.ann), '', '玩家手機安靜');
    if (!noTv) want(await heard(g.host), '', '有電視時主持人手機安靜');
    if (noTv) {
      await g.host.page.reload();
      await w.tick(1000);
      await g.host.tap('[data-tab=game]');
      await w.tick(500);
      want((await heard(g.host)).includes('fanfare'), false, '重新整理補播');
    }
  }
};
