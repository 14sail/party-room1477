// 主持的流程：一次加很多人、整批復原、設定記得住、停止投影回排行榜、下場玩時的主持列
const { startGame, more, shut } = require('../room-setup.cjs');
module.exports = async (w) => {
  const g = await startGame(w, 'stop', {}, { plays: true });
  const { host, tv, ann } = g;
  const logs = () => Object.values(g.room().log || {});
  await ann.sees('等主持人開始'); // 第一個遊戲就要自動切到遊戲分頁
  await more(host, 'score');
  await host.act('scoreTo', { d: 'p' });
  await host.act('pick', { id: 'p:p1' });
  await host.act('pick', { id: 'p:p2' });
  await w.snap('選了兩個人');
  await host.act('scoreMany', { d: 50 });
  if (logs().length !== 2 || new Set(logs().map((l) => l.at)).size !== 1) throw new Error('兩個人沒有一起加到');
  await tv.sees('小安、阿寶');
  await w.snap('一起加分');
  await more(host, 'score'); // 加完自己收起來
  await host.act('pickAll', { d: 1 });
  await host.type('[data-draft=many]', '-30');
  await host.tap('送出');
  if (logs().length !== 6) throw new Error('全選沒有加到每個人');
  await host.tap('[data-tab=score]');
  await host.sees('等 4 個 −30');
  await host.sure('undo');
  if (logs().length !== 2) throw new Error('復原沒有整批退回');
  await host.act('multi');
  await w.snap('計分榜一次加很多人');

  await host.tap('[data-tab=game]');
  await host.act('setMode', { id: 'team' });
  await host.sees('每隊的小隊長都進來才能用');
  await w.edit((d) => (d.rooms.PARTY2.teams.t1.cap = 'p2'));
  await host.act('setBy', { d: 'cap' });
  await w.snap('設定');
  await host.act('sheet', { id: 'more' });
  await host.sure('endGame');
  await host.act('startGame', { id: 'a:stop' });
  const set = g.room().show.set['a:stop'];
  if (set.mode !== 'team' || set.by !== 'cap') throw new Error('上次的設定沒記住');

  await more(host, 'tv');
  await host.act('fcGo', { id: 'intro' });
  await host.act('fcEnd');
  await tv.sees('紅隊', '小安');
  await ann.sees('按停！'); // 手機遊戲正在玩，不跳走
  await host.sure('endGame');
  await host.act('fcGo', { id: 'text' });
  await ann.tap('[data-tab=game]');
  await host.act('fcEnd');
  await ann.sees('小安', '阿寶', '我的隊');
  await w.snap('停止投影');

  await host.act('startGame', { id: 'a:stop' });
  await more(host, 'score');
  await host.sees('給個人');
  await w.snap('更多打開');
  await shut(host);
  await w.snap('主持列');

  // 連點「下一步」：第二下不能算到換上來的那顆
  await w.close();
  w.devices = [];
  const c = await startGame(w, 'c24');
  await c.host.page.evaluate(() => {
    const go = () => document.querySelector('.next .go').click();
    go();
    setTimeout(go, 150);
  });
  await w.tick(300);
  if (c.play().st) throw new Error('連點「出題」直接開始了');

  // 下場玩：主持列不蓋住「停！」，窄手機和橫放都不擠爆
  const fits = async (d, sel) => {
    for (const [width, height] of [
      [375, 667],
      [375, 553], // 小手機，網址列還在
      [320, 568],
      [667, 375],
    ]) {
      await d.page.setViewportSize({ width, height });
      const bad = await d.page.evaluate((s) => {
        scrollTo(0, 0);
        const bar = document.querySelector('.host-bar').getBoundingClientRect();
        const out = [...document.querySelectorAll('.host-bar .btn')].filter(
          (b) => b.scrollWidth > b.clientWidth || b.getBoundingClientRect().right > innerWidth || b.offsetHeight < 44,
        );
        if (out.length) return '主持列放不下「' + out[0].innerText + '」';
        if ([...document.querySelectorAll('#app *')].some((e) => e.getBoundingClientRect().right > innerWidth + 1))
          return '橫向超出';
        return s && bar.top - document.querySelector(s).getBoundingClientRect().bottom < 16 ? '主持列太靠近按鈕' : '';
      }, sel);
      if (bad) throw new Error(`${width}x${height} ${bad}`);
    }
  };
  for (const [id, start, sel] of [
    ['stop', 'stpStart', '.stp-btn'],
    ['mime', 'mmStart', ''],
  ]) {
    await w.close();
    w.devices = [];
    const p = await startGame(w, id, {}, { plays: true });
    await p.host.act(start);
    await w.tick(3300);
    await fits(p.host, sel);
    if (id === 'stop') {
      await p.host.tap('.next .go'); // 要確認的字最長
      await fits(p.host, sel);
      await p.host.act('stpHit');
      await p.host.act('stpOpen');
      await fits(p.host, ''); // 多一行直接加分
    }
  }
};
