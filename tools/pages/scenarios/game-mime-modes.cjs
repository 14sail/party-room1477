// 手忙腳亂：不分隊、分隊、主持人＋玩家（看不到題目）、沒電視借手機、換手機
const { startGame, endGame, more, shut } = require('../room-setup.cjs');

const picked = (d) =>
  d.page.evaluate(() =>
    [...document.querySelectorAll('#app [data-act=pick][aria-pressed=true]')].map((b) => b.dataset.id).join(),
  );
const same = (now, want, what) => {
  if (now !== want) throw new Error(`${what}：應該是 ${want}，現在是 ${now}`);
};
const gate = '.tv-gate.phone';
const has = async (d, sel, want) => {
  if (!!(await d.page.locator(sel).count()) !== want) throw new Error(`${d.name} ${want ? '沒有' : '不該有'} ${sel}`);
};

const HOST2 = async (w) => {
  await w.edit((d) => (d.rooms.PARTY2.hosts.h2 = { t: w.time, play: false }));
  const h2 = await w.open('h2', 'room.html?r=PARTY2&k=abcdefghij', { user: { uid: 'h2', isAnonymous: true } });
  await h2.tap('[data-tab=game]');
  return h2;
};

module.exports = async (w) => {
  const again = async (...a) => {
    await w.close();
    w.devices = [];
    return startGame(w, 'mime', ...a);
  };
  // 比一次：答對 n 題就提早結束（下場玩的在「更多」裡）
  const run = async (g, n) => {
    await w.tick(3200);
    for (let i = 0; i < n; i++) await g.host.act('mmRight');
    if (g.room().hosts.host.play) await more(g.host, 'game');
    await g.host.sure('mmEnd');
    await w.tick(1500);
  };
  const cur = (g) => g.play().cur;

  // 不分隊：12 個人，主持人可以改點別人；電視只列前幾名
  const many = Object.fromEntries(
    [...Array(12)].map((_, i) => [
      `p${i + 1}`,
      { n: `玩家${i + 1}`, o: i, ...(i < 2 && { by: ['ann', 'bob'][i], av: 'lin' }) },
    ]),
  );
  let g = await startGame(w, 'mime', { players: many }, { solo: true });
  await g.host.act('mmTeam', { key: 'p2' });
  await g.bob.tap('[data-tab=game]');
  await g.bob.sees('玩家2 上場');
  await g.host.act('mmStart');
  await w.tick(3200);
  await g.host.sees(cur(g)); // 只主持可以先看題目
  await g.tv.sees(cur(g), '玩家2 上場');
  await g.bob.sees('答對 0 題');
  await g.bob.notSees(cur(g));
  await g.host.act('mmRight');
  await g.host.sure('mmEnd');
  await w.tick(1500);
  if (g.play().res['1_p2'] !== 1) throw new Error('成績沒有記給上場的人');
  await g.host.act('mmNext', { d: 'p1' });
  await w.edit((d) => {
    const p = d.rooms.PARTY2.play.mime;
    for (let i = 3; i <= 12; i++) p.res[`1_p${i}`] = i % 5;
  });
  await g.host.act('mmStart');
  await run(g, 5);
  same(await picked(g.host), 'p:p1', '不分隊預選');
  await w.tick(1000);
  await g.tv.sees('玩家1 贏！');
  const fits = await g.tv.page.evaluate(() => {
    const b = document.querySelector('.mm-table').getBoundingClientRect();
    return document.querySelectorAll('.mm-table li').length === 5 && b.bottom <= innerHeight;
  });
  if (!fits) throw new Error('電視的成績表放不下');
  await w.snap('不分隊結果');
  await g.host.act('mmRound', { d: 1 });
  await g.tv.sees('第 2 回合', '玩家1');

  // 分隊：隊員照出場順序輪流
  g = await again();
  await g.ann.tap('[data-tab=game]');
  await g.ann.sees('小安 上場');
  await g.host.act('mmStart');
  await run(g, 1);
  await g.host.act('mmNext', { d: 't1' });
  await g.tv.sees('藍隊', '阿寶 上場');
  await g.host.act('mmStart');
  await run(g, 2);
  same(await picked(g.host), 't:t1', '分隊預選');
  await g.host.act('scoreTo', { d: 'p' });
  same(await picked(g.host), 'p:p2', '分隊預選上場的人');
  await w.snap('分隊結果');
  await g.host.act('mmRound', { d: 1 });
  await g.tv.sees('第 2 回合', '凱西 上場');
  // 玩家手機被拉去看投影：也不能有題目
  await w.edit((d) => (d.rooms.PARTY2.focus.pull = true));
  await g.host.act('mmStart');
  await w.tick(3200);
  await g.tv.sees(cur(g));
  await g.ann.notSees(cur(g));

  // 主持人＋玩家：用主持列，頁面和「更多」都看不到題目
  g = await again({}, { plays: true });
  await g.host.act('mmStart');
  await g.host.sees('小安 上場', '準備');
  await w.tick(3200);
  await g.host.notSees(cur(g));
  await w.snap('下場玩進行中');
  await g.host.act('mmRight');
  await g.host.act('mmPass');
  await w.tick(g.play().st + 183000 - w.time, true);
  await w.tick(400);
  await has(g.host, '.host-bar [data-act=mmNext]:disabled', true); // 剛好還在按答對，不能誤按成換隊
  await w.tick(1500);
  await g.host.sees('時間到', '答對 1 題', '換藍隊');
  await g.host.act('mmNext');
  await g.host.act('mmStart');
  await w.tick(3200);
  await more(g.host, 'game');
  await g.host.notSees(cur(g));
  await g.host.act('sheetSec', { id: 'tv' });
  await g.host.act('watch'); // 「在我手機看」也不能有題目
  await g.host.sees('3:00');
  await g.host.notSees(cur(g));
  await g.host.tap('[data-fc=close]');
  await shut(g.host);
  await g.host.act('mmRight');
  await g.host.act('mmRight');
  await w.tick(180000, true);
  await w.tick(2000);
  await more(g.host, 'score');
  same(await picked(g.host), 't:t1', '下場玩預選');
  await shut(g.host);
  await g.host.act('mmRound', { d: 1 });

  // 沒電視：問用誰的手機，那支手機點了就開始
  g = await again({}, { noTv: true });
  await g.host.act('mmStart');
  await g.host.sees('用誰的手機當電視？');
  await w.snap('選手機');
  await g.host.act('mmScreen', { id: 'p1' });
  await g.host.sees('等小安的手機點開始');
  await has(g.ann, gate, true);
  await w.snap('等手機');
  await g.host.act('mmScreen', { id: 'p2' }); // 還沒點，換一支
  await has(g.ann, gate, false);
  await g.bob.tap(`${gate} button`);
  if (!g.play().st || g.play().want) throw new Error('手機點了沒有開始');
  await w.tick(3200);
  await g.bob.sees(cur(g));
  await g.ann.notSees(cur(g));
  const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join());
  const once = (await heard(g.bob)).split(',').filter((x) => x === 'whoosh.mp3').length;
  if (once !== 1 || (await heard(g.host)) || (await heard(g.ann)))
    throw new Error('聲音應該只從借來的手機出，而且只響一次');
  await w.snap('借手機進行中');
  // 進行中換手機：計時不中斷
  const st = g.play().st;
  await g.host.act('mmSwap');
  await g.host.act('mmScreen', { id: 'p1' });
  await has(g.bob, '#focus .mm', false);
  await g.ann.tap(`${gate} button`);
  await g.ann.sees(cur(g));
  if (g.play().st !== st) throw new Error('換手機中斷了計時');
  await g.host.act('mmSwap'); // 選同一支：什麼都不變
  await g.host.act('mmScreen', { id: 'p1' });
  if (!g.play().ready) throw new Error('選同一支手機不能要他再點一次');
  await g.host.sure('mmEnd');
  await w.tick(1500);
  await g.host.act('mmNext');
  await g.host.act('mmStart');
  await run(g, 1);
  await g.ann.sees('時間到');
  same(await picked(g.host), 't:t1', '沒電視預選');
  await g.host.sure('mmReset');
  if (g.play().who !== 'ann' || !g.play().ready || g.play().res) throw new Error('全部重來弄丟了手機');
  await g.host.act('mmStart');
  await w.tick(3200);
  await heard(g.ann);
  await endGame(w, g);
  await w.tick(5000);
  await has(g.ann, '#focus .mm', false);
  if (await heard(g.ann)) throw new Error('結束後那支手機還有聲音');

  // 沒電視、主持人＋玩家、不分隊：同一頁選手機
  g = await again({}, { noTv: true, plays: true, solo: true });
  await g.host.act('mmStart');
  await g.host.sees('用誰的手機當電視？');
  await has(g.host, '[data-act=mmScreen][data-id=p3]', false);
  await w.snap('下場玩選手機');
  await g.host.act('mmScreen', { id: 'p1' });
  await g.ann.tap(`${gate} button`);
  await w.tick(3200);
  await g.host.notSees(cur(g));
  await g.host.act('mmRight');
  await g.ann.sees(cur(g), '答對 1');

  // 沒電視、沒有人進房：只主持的人自己看題目
  g = await again({ players: { p1: { n: '小安', o: 1 } } }, { noTv: true, solo: true });
  await g.host.tap('#sound');
  await g.host.act('mmStart');
  await w.tick(3200);
  await g.host.sees(cur(g));
  if (!(await heard(g.host)).includes('whoosh')) throw new Error('沒電視、自己看題目，聲音要從主持人手機出');

  // 兩位主持人：同時按只算一次；自己的題目不互相蓋掉
  g = await again();
  const h2 = await HOST2(w);
  const bank = '[data-draft=bank]';
  await g.host.type(bank, '蘋果派 香蕉船');
  await g.host.tap('存題目');
  if ((await h2.page.inputValue(bank)) !== '蘋果派 香蕉船') throw new Error('另一位主持人的題目欄沒有更新');
  await h2.type(bank, '蘋果派 香蕉船 新題');
  await g.host.type(bank, '香蕉船 別題');
  await g.host.tap('存題目');
  if ((await h2.page.inputValue(bank)) !== '蘋果派 香蕉船 新題') throw new Error('打到一半的題目被洗掉了');
  await h2.tap('存題目');
  same(g.play().extra, '香蕉船 別題 新題', '兩位主持人存題目');
  await g.host.act('mmStart');
  await w.tick(3200);
  const k = g.play().k;
  await Promise.all(
    [g.host, h2].map((d) => d.page.evaluate(() => document.querySelector('[data-act=mmRight]').click())),
  );
  await w.tick(200);
  same(g.play().n, 1, '兩位主持人同時按「答對」');
  same(g.play().k, k + 1, '同時按只換一題');
  for (const d of [g.host, g.host, h2]) await d.act('mmRight');
  same(g.play().n, 4, '連續按「答對」');
  for (const d of [g.host, h2]) await d.notSees('沒存成功');

  // 房間關了：時間到不再一直試著寫成績（規則會擋，主控台會有錯誤）
  await w.edit((d) => (d.rooms.PARTY2.info.open = false));
  await w.tick(200000, true);
  await w.tick(1000);
};
