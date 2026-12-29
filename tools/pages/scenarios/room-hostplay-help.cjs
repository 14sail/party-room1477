// 問號第一行：每個遊戲、每個階段都要說對，照做不會太早結束、不會跳錯誤（ISSUES.md FE-25）
const { ROOM, startGame, more, shut } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

module.exports = async (w) => {
  let g;
  let name;
  const again = async (id, opt = {}, extra = {}) => {
    await w.close();
    w.devices = [];
    name = `${id}${opt.plays === false ? '（只主持）' : ''}`;
    g = await startGame(w, id, extra, { plays: true, solo: true, ...opt });
  };
  const says = async (stage, text) => {
    const now = await g.host.page.evaluate(async () => {
      const next = () => new Promise((r) => queueMicrotask(() => queueMicrotask(r)));
      const open = document.querySelector('.sheet');
      if (!open) document.querySelector('.help-btn').click();
      await next();
      const t = document.querySelector('.help-now');
      const s = t ? t.innerText : '';
      if (!open) document.querySelector('.sheet-x').click();
      await next();
      return s;
    });
    must(now === text, `${name} ${stage}：問號說「${now}」，應該是「${text}」`);
    must(!now || now.startsWith('現在按') || [...now].length <= 12, `${now} 超過 12 個字`);
  };
  const go = () => g.host.tap('.next .go');

  for (const plays of [true, false]) {
    const me = (a, b) => (plays ? a : b);
    const opt = { plays };

    await again('stop', opt);
    await says('還沒開始', '現在按「開始」');
    await go();
    await says('倒數', '準備，倒數中');
    await w.tick(3500);
    await says('在數', me('覺得到了就按「停！」', '等大家按完，再揭曉'));
    await g.ann.act('stpHit');
    if (plays) await g.host.act('stpHit');
    await says('還有人沒按', '等大家按完，再揭曉');
    if (plays) await g.host.sees('2 / 3 人按了', '等大家按完');
    await g.bob.act('stpHit');
    await says('都按了', '現在按「揭曉」');
    if (plays) {
      await g.host.sees('3 / 3 人按了', '按「揭曉」');
      await g.host.notSees('等大家按完');
    }
    await go();
    await says('結果', '現在按 +50 或 +100');
    await go();
    await w.tick(120000, true);
    await w.tick(300);
    await says('時間過了', '現在按「揭曉」');

    await again('c24', opt);
    await says('還沒出題', '現在按「出題」');
    await go();
    await says('出好題', '現在按「開始」');
    await go();
    await says('倒數', '準備，倒數中');
    await w.tick(3400);
    await says('在算', me('算出來就按「想到了」', '等大家想到，再公布'));
    if (plays) await g.host.act('c24Buzz');
    await g.ann.act('c24Buzz');
    await says('還有人在想', '等大家想到，再公布');
    await g.bob.act('c24Buzz');
    await says('都想到了', '現在按「公布解答」');
    await go();
    await says('公布', '現在按 +50 或 +100');

    await again('dg', opt);
    await says('還沒開始', '現在按「開始念題」');
    await go();
    await says('倒數', '準備紙筆');
    await w.tick(6000);
    await says('念題', '聽題目，畫在紙上');
    await w.tick(60000, true);
    await w.tick(300);
    await says('畫完', '現在按「出第 1 題」');
    await go();
    await says('念問題', '念完就能搶答');
    await w.tick(4500);
    await says('搶答倒數', '倒數完就能搶答');
    await w.tick(3500);
    await says('搶答', me('會的就按「搶答！」', '等人搶答，都不會再公布'));
    await g.ann.act('dgBuzz');
    if (plays) {
      await says('別人搶到', '會的就按「搶答！」');
      await g.host.act('dgBuzz');
      await says('自己排隊', '等前面的人答完');
    } else await says('有人搶到', '等搶到的人答完');
    await g.bob.act('dgBuzz');
    const wrong = async (d) => {
      await d.type('#f-dg', '不知道');
      await d.tap('送出');
    };
    await wrong(g.ann);
    if (plays) {
      await says('自己在答', '打好答案，按「送出」');
      await wrong(g.host);
    }
    await says('等下一個', '等搶到的人答完');
    await wrong(g.bob);
    await says('都答錯', '現在按「公布答案」');
    await go();
    await says('公布', '現在按「出第 2 題」');

    await again('c4', opt);
    await says('沒選人', '先選誰對誰');
    await g.host.choose('[data-draft=c4a]', 'p1');
    await g.host.choose('[data-draft=c4b]', 'p1');
    await says('選到同一個', '選兩個不同的');
    await g.host.choose('[data-draft=c4b]', 'p2');
    await g.host.page.evaluate(() => document.activeElement.blur());
    await w.tick(200);
    await says('選好了', '現在按「開始」');
    await go();
    await says('下棋', '');
    for (let i = 0; i < 3; i++) {
      await g.ann.act('c4Drop', { d: 0 });
      await g.bob.act('c4Drop', { d: 1 });
    }
    await g.ann.act('c4Drop', { d: 0 });
    await says('贏了', '現在按 +50 或 +100');

    await again('blink', opt);
    await says('還沒開始', '現在按「開始」');
    await go();
    await says('準備', '準備，看好黃金');
    await w.tick(1500);
    await says('亮黃金', '記住黃金在哪');
    await w.tick(2500);
    await says('換位置', '盯住黃金，別眨眼');
    await w.tick(14000);
    await says('選碗', me('先選一個碗', '等大家選好，再掀開'));
    const gold = await g.host.page.evaluate(async (m) => {
      const x = await import('/test/games/blink/mix.js');
      return x.mix(m.seed, m.lv, x.levels(m.run)[m.lv - 1], m.run.trick).end;
    }, g.play());
    await g.ann.act('blPick', { d: gold });
    if (plays) {
      await says('別人選了，自己還沒', '先選一個碗');
      await g.host.act('blPick', { d: gold });
    }
    await says('還有人沒選', '等大家選好，再掀開');
    await g.bob.act('blPick', { d: gold });
    await says('都選了', '現在按「掀開」');
    await go();
    await says('掀開中', '看誰猜對');
    await w.tick(3000);
    await says('結果', '現在按 +50 或 +100');

    await again('boom', opt);
    await says('沒選人', '先選誰對誰');
    await g.host.choose('[data-draft=bma]', plays ? 'p3' : 'p1');
    await g.host.choose('[data-draft=bmb]', 'p4');
    await g.host.page.evaluate(() => document.activeElement.blur());
    await w.tick(200);
    await says('選好了', '現在按「擺船」');
    await go();
    await says('擺船', me('船擺好就按「好了」', '幫他擺，再按「好了」'));
    if (plays) await g.host.act('bmOk');
    await says('對手沒手機', me('按「幫他擺好」', '幫他擺，再按「好了」'));
    if (plays) await g.host.act('bmHelp');
    else {
      await g.host.act('bmOk');
      await says('等小安', '等小安擺好');
      await g.ann.act('bmOk');
    }
    await says('都好了', '現在按「開始」');
    await go();
    await says('開戰', '準備開砲');
    await w.tick(3200);
    const free = (s) => Array.from({ length: 64 }, (_, i) => i).find((i) => g.play().fleet[s].m[i] === undefined);
    await says('輪到先打的', me('點一格，再按「發射」', '等小安開砲'));
    const first = me(g.host, g.ann);
    await first.act('bmAim', { d: free(1) });
    if (plays) await says('瞄準了', '按「發射」');
    await first.act('bmFire');
    await says('砲彈在飛', '看打中了沒');
    await w.tick(3200);
    await says('幫沒手機的打', '點一格，再按「發射」');
    await g.host.act('bmAim', { d: free(0) });
    await g.host.act('bmFire');
    await w.tick(3200);
    if (plays) await more(g.host, 'game');
    await g.host.sure('bmEnd');
    await says('平手', '平手，要加分按 +50');

    await again('bottle', opt);
    await says('還沒選人', '現在按「選第一個人」');
    await go();
    await says('選了人', '現在按「抽」');
    await go();
    await says('在抽', '等它停下來');
    await w.tick(3000);
    await says('抽到了', '推完再加分');
    if (plays) {
      await g.host.act('winScore', { d: 50 });
      await says('加完分', '現在按「換下一個」');
    }

    await again('rice', opt);
    await says('沒挑人', '先選誰要比');
    await g.host.act('rcPick', { id: 'p1' });
    await g.host.act('rcPick', { id: 'p2' });
    await says('沒填', '先填要裝和秤到');
    if (plays) await g.host.sees('填好按「公布」');
    for (const [k, t, v] of [
      ['q', 'p1', 100],
      ['q', 'p2', 100],
      ['m', 'p1', 130],
      ['m', 'p2', 101],
    ])
      await g.host.type(`[data-app=rice][data-k=${k}][data-t=${t}]`, String(v));
    await says('填好', '現在按「公布」');
    await go();
    await says('數字在跳', '看誰最接近');
    await w.tick(4000);
    await says('公布', '現在按 +50 或 +100');

    await again('mime', { ...opt, solo: false });
    await says('還沒開始', '現在按「開始 3:00」');
    await go();
    await says('倒數', '準備，倒數中');
    await w.tick(3400);
    await says('在比', '猜對就按「答對」');
    await w.tick(180000, true);
    await w.tick(100);
    await says('時間剛到', '時間到');
    await w.tick(1500);
    await says('換下一隊', '現在按「換藍隊」');
    await go();
    await go();
    await w.tick(3400);
    await g.host.act('mmRight');
    await w.tick(180000, true);
    await w.tick(1500);
    await says('比完', '現在按 +50 或 +100');
  }

  // 沒電視的手忙腳亂：先借手機；沒有別人的手機要說缺什麼
  await again('mime', { noTv: true });
  await go();
  await says('要選手機', '選誰的手機當電視');
  await g.host.act('mmScreen', { id: 'p1' });
  await says('等手機', '等那支手機點開始');
  await again('mime', { noTv: true });
  await w.edit((d) => ['p1', 'p2'].forEach((p) => delete d.rooms[ROOM].players[p].by));
  await says('沒有別支手機', '要再一支手機進來');
  await go();
  await g.host.sees('要再一支手機進來');

  // 自己新增的實體遊戲：說的是這位主持人看得到的按鈕
  for (const [plays, act] of [
    [true, '加分'],
    [false, '結束'],
  ]) {
    await again('stop', { plays }, { lineup: { 0: 'a:stop', 1: 'l:ox' } });
    if (plays) await g.host.act('sheet', { id: 'more' });
    await g.host.sure('endGame');
    await g.host.act('startGame', { id: 'l:ox' });
    await g.host.tap('.help-btn');
    const steps = await g.host.page.locator('.help-steps').innerText();
    await shut(g.host);
    must(steps.includes(`「${act}」`), `實體遊戲沒說要按「${act}」：${steps}`);
    must((await g.host.page.getByRole('button', { name: act, exact: true }).count()) > 0, `畫面上沒有「${act}」`);
  }

  await w.snap('問號');
};
