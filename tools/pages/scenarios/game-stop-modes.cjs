// 按停！：不分隊、分隊、只讓小隊長、主持人＋玩家、沒電視、沒分到隊的人
const { startGame, endGame, more, shut } = require('../room-setup.cjs');

const picked = (d) =>
  d.page.evaluate(() =>
    [...document.querySelectorAll('#app [data-act=pick][aria-pressed=true]')].map((b) => b.dataset.id).join(),
  );
const same = (now, want, what) => {
  if (now !== want) throw new Error(`${what}：應該是 ${want}，現在是 ${now}`);
};
const noBtn = async (d, act) => {
  if (await d.page.locator(`[data-act=${act}]`).count()) throw new Error(`${d.name} 不該有 ${act} 按鈕`);
};
const aim = (g) => (g.play().st + g.play().tg - g.host.world.time - 500) | 0; // 走到目標前半秒

module.exports = async (w) => {
  const open = async (...a) => {
    const g = await startGame(w, 'stop', ...a);
    await g.host.type('[data-draft=stpLo]', '5');
    await g.host.type('[data-draft=stpHi]', '8');
    return g;
  };
  const again = async (...a) => {
    await w.close();
    w.devices = [];
    return open(...a);
  };
  const start = async (g) => {
    await g.host.act('stpStart');
    await g.host.sees('揭曉');
    await w.tick(aim(g));
  };

  // 不分隊：最接近的人贏，加分先選好他
  let g = await open({}, { solo: true });
  await start(g);
  await g.host.sees('0 / 2 人按了');
  await g.bob.act('stpHit');
  await w.tick(3000);
  await g.ann.act('stpHit');
  await g.host.act('stpOpen');
  same(await picked(g.host), 'p:p2', '不分隊預選');
  await g.host.sees('再一局');
  await w.snap('不分隊揭曉');
  await endGame(w, g);

  // 分隊：隊伍成績是隊裡最接近的那個人；沒分到隊的人不能按
  const five = {
    joined: Object.fromEntries(['tv', 'ann', 'bob', 'cat', 'dan'].map((u) => [u, 'abcdefghij'])),
    players: {
      p1: { n: '小安', o: 1, team: 't0', by: 'ann', av: 'GreenNinja' },
      p2: { n: '阿寶', o: 2, team: 't1', by: 'bob', av: 'lin' },
      p3: { n: '凱西', o: 3, team: 't0', by: 'cat' },
      p4: { n: 'David', o: 4, by: 'dan' },
    },
  };
  g = await again(five);
  const dan = await w.open('dan', 'room.html?r=PARTY2&k=abcdefghij', { user: { uid: 'dan', isAnonymous: true } });
  await dan.tap('[data-tab=game]');
  await g.host.act('setMode', { id: 'team' });
  await dan.sees('你還沒有隊伍');
  await start(g);
  await g.host.sees('0 / 3 人按了');
  await noBtn(dan, 'stpHit');
  await g.ann.act('stpHit');
  await w.tick(2000);
  await g.bob.act('stpHit');
  await g.host.act('stpOpen');
  await g.tv.sees('紅隊', '小安・', '藍隊', '沒按：凱西');
  await g.tv.notSees('David');
  same(await picked(g.host), 't:t0', '分隊預選');
  await g.host.act('scoreTo', { d: 'p' });
  same(await picked(g.host), 'p:p1', '分隊預選代表');
  await w.snap('分隊揭曉');
  // 四隊、每人都按了：電視也要放得下
  await w.edit((d) => {
    const r = d.rooms.PARTY2;
    Object.assign(r.teams, { t2: { n: '綠隊', o: 2 }, t3: { n: '黃隊', o: 3 } });
    for (let i = 0; i < 8; i++) {
      r.players[`q${i}`] = { n: `玩家${i}`, o: 9 + i, team: `t${i % 4}`, by: `u${i}` };
      r.play.stop.hit[`u${i}`] = { p: `q${i}`, ms: 1000 * i };
    }
  });
  await w.snap('四隊揭曉');
  const over = await g.tv.page.evaluate(() => {
    const top = document.querySelector('.fc-stp .stp-tg').getBoundingClientRect().top;
    return top < 0 || document.querySelector('.stp-box').getBoundingClientRect().bottom > innerHeight;
  });
  if (over) throw new Error('電視的名次放不下');

  // 只讓小隊長
  g = await again({}, { caps: true });
  await w.edit((d) => {
    d.rooms.PARTY2.teams.t0.cap = 'p3';
    d.rooms.PARTY2.players.p3.by = 'cat';
  });
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await start(g);
  await noBtn(g.ann, 'stpHit');
  await g.ann.sees('這一場由小隊長凱西按');
  await g.host.sees('0 / 2 人按了');
  await g.bob.act('stpHit');
  await g.host.act('stpOpen');
  same(await picked(g.host), 't:t1', '小隊長預選');
  await w.snap('只讓小隊長');

  // 主持人＋玩家：整局都在同一頁
  g = await again({}, { solo: true, plays: true });
  await g.host.act('stpStart');
  if (!(await g.host.page.locator('.host-bar [data-act=stpOpen]:disabled').count())) throw new Error('倒數中不能揭曉');
  await w.tick(aim(g));
  await g.host.act('stpHit');
  await w.snap('主持人按了');
  await g.host.act('stpOpen');
  await more(g.host, 'score');
  same(await picked(g.host), 'p:p3', '主持人自己贏');
  await shut(g.host);
  await g.host.act('stpStart');
  await w.tick(4000);
  await g.host.sure('stpOpen'); // 自己還沒按，要按兩下
  await g.host.sees('沒有人按');

  // 沒電視
  g = await again({}, { solo: true, noTv: true });
  await g.host.tap('#sound');
  await start(g);
  await g.ann.act('stpHit');
  same(g.play().hit.ann.st, g.play().st, '記下是哪一局按的');
  await g.host.act('stpOpen');
  // 聲音從主持人手機出：倒數、開始、有人按、揭曉；玩家手機安靜
  const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join());
  const all = await heard(g.host);
  for (const x of ['tap', 'bell', 'ding', 'fanfare']) if (!all.includes(x)) throw new Error('主持人手機沒有聲音：' + x);
  same(all.split('bell').length, 2, '開始只響一聲');
  if (await heard(g.ann)) throw new Error('玩家手機不該有聲音');
  await g.bob.sees('小安', '差');
  await w.snap('沒電視揭曉');
  await endGame(w, g);
};
