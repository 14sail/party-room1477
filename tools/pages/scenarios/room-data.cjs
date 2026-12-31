// 房間資料：邀請碼不進房間、換入場碼電視跟著換、兩位主持人同時排遊戲、換隊後分數跟人走、搶同一個名字
const { ROOM, INVITE, seed, user, openHost, openPlayer, openTv } = require('../room-setup.cjs');
module.exports = async (w) => {
  seed(w, { lineup: { 0: 'l:ox', 1: 'l:ball', 2: 'a:stop' } });
  const room = () => w.db.data.rooms[ROOM];
  const line = () => Object.values(room().lineup || {}).join();
  const is = (what, got, want) => {
    if (got !== want) throw new Error(`${what}是「${got}」，應該是「${want}」`);
  };
  const data = (d, code) => d.page.evaluate((c) => import('/test/room/data.js').then((m) => eval(c)), code);
  // 兩台都還沒收到對方的更新時各按一下
  const together = async (...taps) => {
    w.publish = async () => {};
    for (const [d, css] of taps) await d.page.click(css);
    await w.settle();
    delete w.publish; // 還原成原本的
    await w.publish();
    await w.tick(300);
  };

  const host = await openHost(w);
  const tv = await openTv(w);

  // 已經選了名字的玩家開主持人連結：直接算下場玩，邀請碼不會出現在房間資料裡
  const ann = await w.open('annhost', `room.html?r=${ROOM}&h=${INVITE}`, { user: user('ann') });
  await ann.act('hostYes');
  await ann.sees('你是主持人了', '小安');
  is('小安的下場玩', room().hosts.ann.play, true);
  if (JSON.stringify(w.db.data.rooms).includes(INVITE)) throw new Error('邀請碼寫進房間了，玩家讀得到');
  is('邀請碼紀錄', w.db.data.hostClaims[ROOM].ann, INVITE);

  // 進過房的人開失效的主持人連結：要說失效，不能沒反應
  const bob = await w.open('bobhost', `room.html?r=${ROOM}&h=${'x'.repeat(16)}`, { user: user('bob') });
  await bob.act('hostYes');
  await bob.sees('主持人連結失效了', '阿寶');
  w.expectProblem(/bobhost：host claim/);

  // 換入場碼：電視的 QR 跟著換，新的人掃得進來
  await w.edit((d) => (d.roomKeys[ROOM] = 'ZZZZZZZZZZ'));
  for (const d of [host, tv, bob])
    if (!(await data(d, 'm.playerUrl()')).endsWith('&k=ZZZZZZZZZZ')) throw new Error(`${d.name} 的入場連結還是舊的`);
  const cat = await w.open('cat', (await data(tv, 'm.playerUrl()')).split('/test/')[1]);
  await cat.sees('你是誰？');

  // 兩個人同時選同一個名字：後面那位（主持人也一樣）看到「有人選了」
  await host.tap('[data-tab=game]');
  const dan = await w.open('dan', (await data(tv, 'm.playerUrl()')).split('/test/')[1]);
  await together([cat, '[data-act=iam][data-id=p3]'], [dan, '[data-act=iam][data-id=p3]']);
  is('凱西', room().players.p3.by, 'cat');
  await dan.sees('有人選了');
  w.expectProblem(/dan：save error/);

  // 兩位主持人同時加遊戲：兩個都在
  await ann.tap('[data-tab=game]');
  await host.act('libToggle');
  if (!(await ann.page.locator('[data-act=addGame]').count())) await ann.act('libToggle');
  await together([host, '[data-act=addGame][data-id="a:c4"]'], [ann, '[data-act=addGame][data-id="a:dg"]']);
  is('一起加遊戲', line(), 'l:ox,l:ball,a:stop,a:c4,a:dg');
  // 一位刪、一位往前移同一刻按：認遊戲不認第幾個
  await together([host, '[data-act=dropGame][data-id="l:ox"]'], [ann, '[data-act=moveGame][data-id="a:c4"]']);
  is('一起改順序', line(), 'l:ball,a:c4,a:stop,a:dg');
  await w.snap('一起排遊戲');

  // 主持人連結遇到連線出錯：不能說失效，連結也要留著
  const real = w.handle;
  w.handle = async function (d, op, a) {
    if (op === 'write' && Object.keys(a).some((k) => k.includes('hostClaims'))) return { error: 'network' };
    return real.call(this, d, op, a);
  };
  const eve = await w.open('evehost', `room.html?r=${ROOM}&h=${INVITE}`, { user: user('eve') });
  await eve.act('hostYes');
  await eve.sees('連不上');
  if (!eve.page.url().includes(INVITE)) throw new Error('連線出錯，主持人連結就不見了');
  w.handle = real;
  w.expectProblem(/host claim/);

  // 遊戲庫讀不到：看得到提示，看不到的遊戲不能被洗掉
  w.db.rules.library['.read'] = false;
  const sam = await w.open('sam', `room.html?r=${ROOM}&h=${INVITE}`);
  await sam.act('hostYes');
  await sam.tap('[data-tab=game]');
  await sam.sees('讀不到遊戲庫');
  w.expectProblem(/library read/);
  await sam.act('moveGame', { id: 'a:stop' });
  await sam.act('dropGame', { id: 'a:c4' });
  await sam.act('libToggle');
  await sam.act('addGame', { id: 'a:rice' });
  is('遊戲庫沒讀到時改清單', line(), 'l:ball,a:stop,a:dg,a:rice');
  await w.snap('遊戲庫讀不到');
  for (const k of ['a:stop', 'a:dg', 'a:rice']) await sam.act('dropGame', { id: k });
  is('只剩看不到的', line(), 'l:ball');

  // 整隊加分留給當時的隊員：換隊、不分隊都跟著人走，隊伍總分不變
  const score = () =>
    data(
      host,
      'm.players().map((p) => p.n + m.ranked().find((x) => x.id === p.id).s).concat(m.rankedTeams().map((t) => t.n + t.s)).join()',
    );
  await w.edit((d) => {
    d.rooms[ROOM].log = { '-A': { to: 't0', k: 't', d: 10, at: 1 } }; // 舊資料沒有 m
    d.rooms[ROOM].players.p4.team = null;
    d.rooms[ROOM].players.p2.team = null;
  });
  is('舊的加分', await score(), '小安10,阿寶0,凱西10,David0,紅隊10,藍隊0');
  await host.tap('[data-tab=score]');
  const give = async (id) => {
    await host.act('row', { id: `t:${id}` });
    await host.act('score', { id, d: '100' });
    await w.tick(1000);
  };
  await give('t0');
  await give('t1'); // 藍隊沒有人
  is('整隊加分', await score(), '小安110,阿寶0,凱西110,David0,紅隊110,藍隊100');
  await w.edit((d) => {
    d.rooms[ROOM].players.p1.team = 't1';
    d.rooms[ROOM].players.p2.team = 't0';
  });
  is('換隊後', await score(), '小安100,阿寶10,凱西110,David0,紅隊110,藍隊100');
  await host.sure('undo');
  await host.sure('undo');
  is('復原後', await score(), '小安0,阿寶10,凱西10,David0,紅隊10,藍隊0');
  await give('t0');
  await w.edit((d) => delete d.rooms[ROOM].teams);
  is('不分隊後', await score(), '小安0,阿寶100,凱西100,David0');
  await w.snap('不分隊');
};
