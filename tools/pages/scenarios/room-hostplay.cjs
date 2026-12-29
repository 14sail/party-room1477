// 主持人＋玩家：九個遊戲都從開始玩到加完分，全程不換分頁、看不到「等主持人」、看不到答案（ISSUES.md FE-25）
const { startGame, more } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const next = (d) => d.tap('.next .go');

module.exports = async (w) => {
  let g;
  let name;
  // 每一步都要成立的事
  const look = async () => {
    const tab = await g.host.page.locator('.tab[aria-current]').innerText();
    must(tab === '遊戲', `${name}：跑到「${tab}」分頁`);
    await g.host.notSees('等主持人', '先到', '看答案', '看解答');
  };
  const open = async (id, opt = {}) => {
    await w.close();
    w.devices = [];
    name = id;
    g = await startGame(w, id, {}, { plays: true, solo: true, ...opt });
    await look();
    await g.host.tap('.host-bar .help-btn');
    const steps = await g.host.page.locator('.help-steps li').count();
    must(steps >= 3 && steps <= 4, `${id}：問號裡有 ${steps} 行`);
    await g.host.tap('.sheet-x');
  };
  // 防手滑：自己還沒作答，第一下只變成問句；手快連點也不算
  const hold = async (say, still) => {
    await g.host.page.evaluate(() => {
      const b = () => document.querySelector('.next [data-hold]').click();
      b();
      setTimeout(b, 150);
    });
    await w.tick(300);
    await g.host.sees(say);
    must(still(), `${name}：還沒作答，按一下就結束了`);
    await w.tick(5200); // 沒有再按就變回來
    await g.host.notSees(say);
  };
  // 直接加分：連點兩下也只加一次，按一下就看得到「已加」
  const pay = async (to, d = 50) => {
    await look();
    const logs = () => Object.values(g.room().log || {});
    const was = logs().length;
    await g.host.page.evaluate((n) => {
      const b = () => (document.querySelector(`[data-act=winScore][data-d="${n}"]`) || document.body).click();
      b();
      b();
      setTimeout(b, 50);
    }, d);
    await w.tick(300);
    const l = logs().slice(was);
    must(l.length === 1 && l[0].to === to && l[0].d === d, `${name}：加分不對 ${JSON.stringify(l)}`);
    await g.host.sees(`已加 +${d}`);
    await w.snap(name);
  };

  await open('stop');
  await next(g.host);
  await w.tick(3500);
  await look();
  await hold('你還沒按，確定？', () => !g.play().open);
  await g.host.act('stpHit');
  await look();
  await next(g.host);
  await pay('p3');
  // 復原後可以再加；下一局是新的一行
  await g.host.sure('undoWin');
  must(!g.room().log, '復原沒有退掉');
  await pay('p3', 100);
  await next(g.host);
  must(!(await g.host.page.locator('.win-row').count()), '下一局還留著上一局的加分');

  await open('c24');
  await next(g.host);
  await look();
  await g.host.notSees(g.play().d.split('').join(' '));
  await next(g.host);
  await w.tick(3200);
  await hold('你還沒按，確定？', () => !g.play().rv);
  await g.host.act('sheet', { id: 'more' });
  await look();
  await g.host.tap('.sheet-x');
  await g.host.act('c24Buzz');
  await next(g.host);
  await pay('p3');

  await open('dg');
  await next(g.host);
  await w.tick(1000);
  await look();
  await w.tick(60000, true);
  await look();
  await next(g.host);
  await w.tick(8000);
  await look();
  await hold('你還沒搶，確定？', () => !g.play().rv);
  await g.host.act('dgBuzz');
  await g.host.notSees('答案：');
  // 搶到了、還沒答：公布也要按兩下
  await g.host.page.evaluate(() => document.activeElement.blur());
  await hold('你還沒答，確定？', () => !g.play().rv);
  // 打字時主持列讓開；答案由資料庫的編號算出來
  must(await g.host.page.locator('.dg-form input').count(), '搶到了沒有地方打答案');
  await g.host.page.focus('#f-dg');
  must(!(await g.host.page.locator('.host-bar').isVisible()), '打答案時主持列擋住');
  const ans = await g.host.page.evaluate(async (s) => {
    const q = await import('/test/games/dg/quiz.js');
    return q.qAns(s, q.qs(s)[s.qi]);
  }, g.play());
  await g.host.type('#f-dg', String(ans));
  await g.host.tap('送出');
  await pay('p3');

  await open('c4');
  await g.host.choose('[data-draft=c4a]', 'p3');
  await g.host.choose('[data-draft=c4b]', 'p2');
  await next(g.host);
  for (let i = 0; i < 3; i++) {
    await g.host.act('c4Drop', { d: 0 });
    await look();
    await g.bob.act('c4Drop', { d: 1 });
  }
  await g.host.act('c4Drop', { d: 0 });
  await pay('p3', 100);
  await g.host.choose('[data-draft=c4b]', 'p1'); // 下一局換人，同一頁就能選
  await next(g.host);
  must(g.play().sides[1].id === 'p1', '下一局沒有換人');

  await open('blink');
  await next(g.host);
  await w.tick(4500);
  await look();
  await w.tick(12000);
  await look();
  await hold('你還沒選，確定？', () => !g.play().rv && !g.play().gv);
  const gold = await g.host.page.evaluate(async (m) => {
    const x = await import('/test/games/blink/mix.js');
    return x.mix(m.seed, m.lv, x.levels(m.run)[m.lv - 1], m.run.trick).end;
  }, g.play());
  await g.host.act('blPick', { d: gold });
  await next(g.host);
  await w.tick(3000);
  await pay('p3');

  await open('boom');
  await g.host.choose('[data-draft=bma]', 'p3');
  await g.host.choose('[data-draft=bmb]', 'p2');
  await next(g.host);
  await look();
  await g.host.act('bmOk');
  await g.bob.act('bmOk');
  await next(g.host);
  await w.tick(3200);
  await look();
  const ships = Object.keys(g.play().fleet[1].m);
  for (const c of ships) {
    await g.host.act('bmAim', { d: c });
    await g.host.act('bmFire');
    await look();
    await w.tick(3000, true);
    await w.tick(200);
  }
  await g.host.sees('凱西 贏了！');
  await pay('p3');
  await g.host.choose('[data-draft=bmb]', 'p1'); // 下一局換人，同一頁就能選
  await next(g.host);
  must(g.play().sides[1].id === 'p1' && !g.play().shot, '下一局沒有換人');

  await open('bottle');
  await g.host.act('btWho', { id: 'p3' }); // 同一頁就能點人
  await look();
  await g.host.act('btNext');
  await g.host.sees('輪到你，確定？');
  await next(g.host);
  await w.tick(3000);
  await g.host.sees('凱西 推');
  await pay('p3');

  await open('rice');
  await g.host.act('rcPick', { id: 'p1' });
  await g.host.act('rcPick', { id: 'p3' });
  for (const [k, t, v] of [
    ['q', 'p1', 100],
    ['q', 'p3', 100],
    ['m', 'p1', 130],
    ['m', 'p3', 101],
  ])
    await g.host.type(`[data-app=rice][data-k=${k}][data-t=${t}]`, String(v));
  await next(g.host);
  await w.tick(4000);
  await pay('p3');

  // 沒電視、分隊：同一頁選手機；加分給隊伍
  await open('mime', { noTv: true, solo: false });
  await next(g.host);
  await g.host.sees('用誰的手機當電視？');
  await g.host.act('mmScreen', { id: 'p1' });
  await g.ann.tap('.tv-gate.phone button');
  for (const n of [2, 0]) {
    await w.tick(3300);
    await look();
    await g.host.notSees(g.play().cur);
    for (let i = 0; i < n; i++) await next(g.host);
    await more(g.host, 'game');
    await g.host.notSees(g.play().cur);
    await g.host.sure('mmEnd'); // 按完自己收起來
    must(!(await g.host.page.locator('.sheet').count()), '按完「提早結束」面板沒收');
    await w.tick(1500);
    if (n) {
      await next(g.host);
      await next(g.host);
    }
  }
  await pay('t0');
};
