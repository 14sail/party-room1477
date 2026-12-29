// 千萬別眨眼的每一種情況：換碗算法、有沒有電視、個人／隊伍／只讓小隊長、主持人下場、一起選／輪流／搶答、限時、幫沒手機的人點
const { pathToFileURL } = require('url');
const { startGame, openPlayer, endGame, more, shut } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

// 只測算式：每一步合法、路徑連續、黃金停在算出來的地方、時間合理
function checkMix({ mix, where, levels, timesFor, HARD, SPEED }) {
  const run = (seed, lv, spec, tricks) => {
    const p = mix(seed, lv, spec, tricks);
    const tag = `seed ${seed} 第 ${lv} 關 ${JSON.stringify(spec)}`;
    must(JSON.stringify(p) === JSON.stringify(mix(seed, lv, spec, tricks)), `${tag} 兩次算的不一樣`);
    const all = p.spots.map((_, i) => i).join();
    let at = p.spots.map((_, i) => i);
    let end = 0;
    for (const s of p.steps) {
      must(s.at.join() === at.join() && s.t >= end, `${tag} 步驟接不起來`);
      end = s.t + s.ms;
      const from = s.mv.map((m) => m[0]);
      must(
        new Set(from).size === from.length &&
          from.slice().sort().join() ===
            s.mv
              .map((m) => m[1])
              .sort()
              .join(),
        `${tag} 有碗疊在一起或不見`,
      );
      if (!s.fake) {
        const next = at.slice();
        s.mv.forEach(([a, b]) => (next[b] = at[a]));
        at = next;
      }
      must(
        at
          .slice()
          .sort((a, b) => a - b)
          .join() === all,
        `${tag} 不是合法的排列`,
      );
    }
    must(end === p.len && at[p.end] === p.gold, `${tag} 黃金不在算出來的位置`);
    // 每個碗連續移動：這一刻到下一刻最多走「最快的速度 × 時間」；停下來剛好在自己的位置
    let was = where(p, -1);
    const dt = spec.ms / 40;
    for (let t = 0; t <= p.len + dt; t += dt) {
      const now = where(p, t);
      now.forEach(([x, y], i) => {
        const far = Math.hypot(x - was[i][0], y - was[i][1]);
        must(far < 1.2, `${tag} 第 ${Math.round(t)} 毫秒，碗 ${i} 跳了 ${far.toFixed(2)} 格`);
      });
      was = now;
    }
    where(p, p.len).forEach(([x, y], bowl) => {
      const [a, b] = p.spots[at.indexOf(bowl)];
      must(Math.hypot(x - a, y - b) < 0.001, `${tag} 停下來沒有對齊`);
    });
    must(p.w <= 6 && p.spots.length === spec.c, `${tag} 一排超過 6 個`);
    return p;
  };
  const kinds = { fake: 0, two: 0, ring: 0, late: 0 };
  for (let c = 3; c <= 18; c++)
    for (let seed = 1; seed <= 12; seed++) {
      const p = run(seed * 7919, 1 + (seed % 10), { c, ms: 200, n: 25, f: 1 }, true);
      p.steps.forEach((s, i) => {
        if (s.fake) kinds.fake++;
        if (s.mv.length === 4 && s.mv.every((m) => m[2] === 0.45)) kinds.two++;
        if (s.mv.some((m) => m[2] === 0)) kinds.ring++;
        if (i && s.t > p.steps[i - 1].t + p.steps[i - 1].ms) kinds.late++;
      });
    }
  must(
    Object.values(kinds).every((n) => n > 20),
    `花招沒有都出現：${JSON.stringify(kinds)}`,
  );
  for (const d of Object.keys(HARD))
    for (let bits = 0; bits < 8; bits++)
      for (const n of [1, 5, 10]) {
        const cf = { d, n, more: !!(bits & 1), fast: !!(bits & 2), many: !!(bits & 4) };
        levels(cf).forEach((spec, i) => {
          const { len } = run(20260110 + i, i + 1, spec, true);
          must(len >= 4000 && len <= 15100, `${JSON.stringify(cf)} 第 ${i + 1} 關換了 ${len} 毫秒`);
        });
      }
  const top = levels({ d: 'mad', n: 5, more: true, fast: true, many: true })[4];
  must(top.c === 18 && top.ms === 100 && top.n >= 40, `瘋狂最後一關不夠瘋：${JSON.stringify(top)}`);
  SPEED.forEach((ms) => must(timesFor(ms).length > 1, `速度 ${ms} 沒有次數可以選`));
}

module.exports = async (w) => {
  const algo = await import(pathToFileURL(require('path').join(w.dir, 'test/games/blink/mix.js')));
  checkMix(algo);

  const label = (d) => d.page.locator('.next .go').innerText();
  const next = async (d, text) => {
    const now = await label(d);
    must(now === text, `下一步應該是「${text}」，現在是「${now}」`);
    await d.tap('.next .go');
  };
  const alt = async (d, text) => {
    const b = d.page.locator('.next .btn:not(.go)');
    must((await b.innerText()) === text, `第二顆應該是「${text}」，現在是「${await b.innerText()}」`);
    await d.tap('.next .btn:not(.go)');
  };
  const count = async (d, sel, n) => {
    const now = await d.page.locator(sel).count();
    must(now === n, `${d.name} 的 ${sel} 應該有 ${n} 個，現在有 ${now} 個`);
  };
  const picks = async (d, ids) => {
    const on = await d.page
      .locator('[data-act=pick][aria-pressed=true]')
      .evaluateAll((l) => l.map((b) => b.dataset.id).join());
    must(on === ids, `預選的應該是 ${ids}，現在是 ${on}`);
  };
  const again = async (opt, cf, more) => {
    if (w.devices.length) await w.close();
    w.devices = [];
    const g = await startGame(w, 'blink', more, opt);
    if (cf) await w.edit((d) => (d.rooms.PARTY2.play = { blink: { cf } }));
    return g;
  };
  const answer = (g) => {
    const m = g.play();
    return algo.mix(m.seed, m.lv, algo.levels(m.run)[m.lv - 1], m.run.trick).end;
  };
  // 畫面上的碗跟算式這一刻的位置一樣（差一格畫面以內）。繞出最上排、最下排的弧線，畫面上會壓扁成 0.6 倍
  const flat = (y, h) => {
    const edge = Math.min(h - 1, Math.max(0, y));
    return edge + (y - edge) * 0.6;
  };
  const spots = (d) =>
    d.page.locator('.bl-live .bl-bowl').evaluateAll((l) =>
      l.map((b) =>
        b.style.transform
          .match(/-?[\d.]+(?=%)/g)
          .slice(0, 2)
          .map((n) => n / 100),
      ),
    );
  const onTrack = async (g, d) => {
    const m = g.play();
    const p = algo.mix(m.seed, m.lv, algo.levels(m.run)[m.lv - 1], m.run.trick);
    const l = await spots(d);
    must(l.length === p.c, `${d.name} 沒有在播換位置`);
    const off = Array.from({ length: 34 }, (_, ago) => {
      const at = algo.where(p, w.time - ago - m.st - 2600);
      return Math.max(...l.map(([x, y], i) => Math.hypot(x - at[i][0], y - flat(at[i][1], p.h))));
    });
    must(Math.min(...off) < 0.02, `${d.name} 的碗位置不對，差 ${Math.min(...off).toFixed(2)} 格`);
  };
  // 電視：最下排的碗繞到最前面（弧高 0.63 格、放大 1.12、歪 13 度）時，不能被底部色條切到
  const clear = async (d) => {
    for (const c of [3, 6, 7, 12, 18]) {
      const { w: cols, h } = algo.layout(c);
      for (const size of [
        [1280, 720],
        [1920, 1080],
      ]) {
        await d.page.setViewportSize({ width: size[0], height: size[1] });
        const over = await d.page.evaluate(
          ([W, H, y]) => {
            const board = document.querySelector('.bl-live');
            const old = [board.getAttribute('style'), board.innerHTML];
            board.style.cssText = `--w:${W};--h:${H}`;
            const b = board.querySelector('.bl-bowl');
            b.style.transform = `translate(0,${y * 100}%) scale(1.12)`;
            b.firstChild.style.transform = 'rotate(13.2deg)';
            const low = b.firstChild.getBoundingClientRect().bottom;
            board.setAttribute('style', old[0]);
            board.innerHTML = old[1];
            return low - document.querySelector('.focus > .bars:last-of-type').getBoundingClientRect().top;
          },
          [cols, h, flat(h - 1 + 0.63, h)],
        );
        must(over <= 0, `${size.join('x')}、${c} 個碗：被底部色條切到 ${over.toFixed(1)}px`);
      }
    }
    await d.page.setViewportSize({ width: 1280, height: 720 });
  };
  // 不是黃金、也不在 skip 裡的碗
  const empty = (g, ...skip) => [0, 1, 2, 3].find((i) => i !== answer(g) && !skip.includes(i));
  const wait = (ms) => w.tick(ms, true).then(() => w.tick(200)); // 直接跳過去，不用每一格都畫
  const stop = (g) => wait(g.play().op - w.time + 300);
  const bowl = (d, i) => d.act('blPick', { d: i });
  const opened = () => wait(1300);
  // 黃金與贏家在露出來之前不能出現在 HTML：把整個投影或 #app 抓出來看
  const noGold = async (...list) => {
    for (const d of list.filter(Boolean)) await count(d, '.bl-gold,.peek', 0);
  };
  const saved = (g) => JSON.stringify(g.play().pick || null);

  // ---- 有電視、個人、一起選、只主持 ----
  let g = await again({ solo: true });
  await g.host.act('blSet', { id: 'd', d: 'hard' });
  await g.host.act('blSet', { id: 'd', d: 'easy' });
  await g.host.act('blLevels', { d: -1 });
  await g.host.act('blLevels', { d: -1 });
  await g.host.act('blFlag', { id: 'cus' });
  await g.host.choose('[data-f=c][data-i="1"]', '12');
  await g.host.choose('[data-f=ms][data-i="1"]', '100');
  must(
    (await g.host.page.locator('[data-f=n][data-i="1"] option').first().innerText()) === '40 次',
    '次數沒有跟著速度換',
  );
  await g.host.act('blFlag', { id: 'cus' });
  await g.host.act('blLevels', { d: -1 });
  await w.snap('設定');
  must(g.play().cf.n === 2 && g.play().cf.lv, '設定沒有存');
  await next(g.host, '開始');
  await g.ann.sees('看電視');
  await w.tick(1500);
  await count(g.tv, '#focus .bl-gold', 1);
  await count(g.host, '#app .peek', 1);
  await noGold(g.ann, g.bob);
  await count(g.ann, '.bl-bowl', 0);
  await count(g.host, '[data-act=blSet]', 0);
  await w.tick(3000);
  // 動畫：碗真的在動；切走再回來、重新整理都接得上
  const a = String(await spots(g.tv));
  await w.tick(400);
  must(a && a !== String(await spots(g.tv)), '電視的碗沒有在動');
  await onTrack(g, g.tv);
  await clear(g.tv);
  await noGold(g.tv, g.ann);
  await g.tv.page.reload();
  await w.tick(300);
  await g.tv.tap('.tv-gate');
  await onTrack(g, g.tv);
  await onTrack(g, g.host);
  must(await g.host.page.locator('.next .go').isDisabled(), '換位置中不能按下一步');
  await wait(g.play().op - w.time - 150);
  await count(g.ann, '[data-act=blPick]', 0);
  await w.tick(500);
  await g.tv.sees('選一個碗');
  await count(g.tv, '.bl-live', 0);
  await noGold(g.tv, g.ann, g.bob);
  await count(g.host, '#app .peek', 1);
  must(
    (await g.host.page
      .locator('#app .bl-bowl')
      .evaluateAll((l) => l.findIndex((b) => b.classList.contains('peek')))) === answer(g),
    '主持人看到的黃金位置不對',
  );
  // 選了可以改
  await bowl(g.ann, empty(g));
  await count(g.ann, '.bl-bowl.on', 1);
  await g.host.sees('1 / 2 人選了');
  await bowl(g.ann, answer(g));
  await bowl(g.bob, empty(g));
  await g.tv.sees('2 / 2 人選了');
  await count(g.tv, '.bl-bowl.sel,.bl-bowl.on,.bl-who', 0);
  await w.snap('一起選');
  // 沒存成功（被規則擋下、斷線）：要提示，不能當成選好了
  w.db.data.rooms.PARTY2.play.blink.op += 60000;
  await bowl(g.bob, answer(g));
  w.db.data.rooms.PARTY2.play.blink.op -= 60000;
  w.expectProblem(/bob.*PERMISSION_DENIED/);
  must((await g.bob.page.locator('#toast').innerText()) === '沒選到，再點一次', '被擋下沒有提示');
  await count(g.bob, `.bl-bowl.on[data-d="${answer(g)}"],.bl-bowl.wait`, 0);
  await g.bob.setOnline(false);
  await bowl(g.bob, answer(g));
  must(g.play().pick['1_0'].bob.b === empty(g), '斷線還寫得進去');
  must((await g.bob.page.locator('#toast').innerText()) === '沒有網路，還沒存', '沒存成功沒有提示');
  await g.bob.setOnline(true);
  await next(g.host, '掀開');
  await noGold(g.tv, g.ann, g.bob);
  await picks(g.host, '');
  await opened();
  await g.tv.sees('小安 猜對了');
  await g.ann.sees('猜對了');
  await g.bob.sees('答錯囉');
  await picks(g.host, 'p:p1');
  await w.snap('一起選掀開');
  await next(g.host, '下一關');
  await stop(g);
  await bowl(g.ann, empty(g));
  await next(g.host, '掀開');
  await opened();
  await g.tv.sees('答錯囉');
  await noGold(g.tv, g.ann);
  await wait(1900);
  await g.tv.sees('黃金在這裡');
  await count(g.tv, '.bl-gold', 1);
  await picks(g.host, '');
  await w.snap('沒人猜中');
  const old = g.play().seed;
  await next(g.host, '再玩一次');
  must(g.play().lv === 1 && g.play().seed !== old && !g.play().pick, '再玩一次沒有重新開始');
  await stop(g);
  must((await label(g.host)) === '等人選' && (await g.host.page.locator('.next .go').isDisabled()), '沒人選不能掀');
  await alt(g.host, '公布');
  await g.tv.sees('黃金在這裡');
  await endGame(w, g, ['cf']);

  // ---- 隊伍、一起選、限時 ----
  const cat = async () => {
    await w.edit((d) => Object.assign(d.rooms.PARTY2.players.p3, { by: 'cat', av: 'EggBoy' }));
    const c = await openPlayer(w, 'cat');
    await c.tap('[data-tab=game]');
    return c;
  };
  g = await again({}, { n: 2, len: 5 });
  let kai = await cat();
  await g.host.act('setMode', { id: 'team' });
  await next(g.host, '開始');
  await stop(g);
  const [no, yes] = [empty(g), answer(g)];
  await bowl(g.ann, no);
  await w.tick(300);
  await bowl(kai, yes); // 一比一：先被選的算
  await count(kai, '.bl-bowl.near', 1);
  await bowl(g.bob, yes);
  await g.bob.sees('選好了');
  await w.snap('隊伍一起選');
  await wait(5200);
  await g.ann.sees('時間到');
  for (const d of [g.ann, g.bob, kai]) await count(d, '[data-act=blPick]', 0);
  // 規則也擋：直接寫資料庫
  const before = saved(g);
  let blocked = false;
  try {
    w.db.write('ann', { 'rooms/PARTY2/play/blink/pick/1_0/ann': { p: 'p1', b: yes, at: { '.sv': 'timestamp' } } });
  } catch (e) {
    blocked = e.code === 'PERMISSION_DENIED';
  }
  must(blocked && saved(g) === before, '時間到了，規則沒有擋');
  await next(g.host, '掀開');
  await opened();
  await g.tv.sees('藍隊 猜對了');
  await g.ann.sees('答錯囉');
  await picks(g.host, 't:t1');
  await w.snap('隊伍掀開');
  await next(g.host, '下一關');
  await stop(g);
  await wait(5200);
  await next(g.host, '公布'); // 時間到、沒人選
  await picks(g.host, '');

  // ---- 只讓小隊長 ----
  g = await again({ caps: true }, { n: 1 });
  kai = await cat();
  await g.host.act('setMode', { id: 'team' });
  await g.host.act('setBy', { d: 'cap' });
  await next(g.host, '開始');
  await stop(g);
  await kai.sees('由小隊長小安按');
  await count(kai, '[data-act=blPick]', 0);
  await bowl(g.ann, answer(g));
  await count(kai, '.bl-bowl.near', 1);
  await next(g.host, '掀開');
  await opened();
  await picks(g.host, 't:t0');

  // ---- 輪流：猜錯換下一個、幫沒手機的人點、被刪掉、公布 ----
  g = await again({ solo: true }, { n: 3, ans: 'turn', len: 10, d: 'hard' });
  await next(g.host, '開始');
  await stop(g);
  await g.tv.sees('輪到 小安');
  await g.ann.sees('輪到你');
  await count(g.bob, '[data-act=blPick]', 0);
  const b1 = empty(g);
  await count(g.tv, '.bl-junk', 0);
  await bowl(g.ann, b1);
  await count(g.tv, '.bl-bowl.sel', 1);
  await next(g.host, '掀開');
  await opened();
  await g.tv.sees('答錯囉');
  await noGold(g.tv, g.ann, g.bob);
  await count(g.tv, '.bl-bowl.open', 1);
  await count(g.tv, '.bl-junk', 1); // 空碗底下的東西，掀開才有
  await picks(g.host, '');
  await w.snap('輪流猜錯');
  await next(g.host, '換下一個');
  await g.bob.sees('輪到你');
  await count(g.bob, `[data-act=blPick][data-d="${b1}"]`, 0); // 猜過的不能再選
  await wait(10100);
  await g.bob.sees('時間到');
  await count(g.bob, '[data-act=blPick]', 0);
  await next(g.host, '換下一個');
  // 凱西沒有手機：主持人幫忙點，也不能點猜過的
  await g.host.sees('凱西 沒有手機');
  await count(g.host, `[data-act=blHelp][data-d="${b1}"]`, 0);
  await g.host.act('blHelp', { d: answer(g) });
  await w.snap('幫忙點');
  await next(g.host, '掀開');
  await opened();
  await g.tv.sees('凱西 猜對了');
  await picks(g.host, 'p:p3');
  // 順序接著輪；輪到的人被刪掉也不會卡住
  await next(g.host, '下一關');
  await stop(g);
  await g.tv.sees('輪到 David');
  await w.edit((d) => delete d.rooms.PARTY2.players.p4);
  await next(g.host, '換下一個');
  await g.tv.sees('輪到 小安');
  // 放開名字：主持人可以幫忙，或換下一個
  await w.edit((d) => delete d.rooms.PARTY2.players.p1.by);
  await g.host.sees('小安 沒有手機');
  await alt(g.host, '換下一個');
  await g.bob.sees('輪到你');
  await wait(10100);
  await next(g.host, '換下一個');
  await g.tv.sees('輪到 凱西');
  await alt(g.host, '公布'); // 沒有下一個人了
  await g.tv.sees('黃金在這裡');
  await picks(g.host, '');

  // 輪流・隊伍：全隊沒手機由主持人幫忙，加分給隊
  g = await again({}, { n: 1, ans: 'turn' });
  await w.edit((d) => delete d.rooms.PARTY2.players.p1.by);
  await g.host.act('setMode', { id: 'team' });
  await next(g.host, '開始');
  await stop(g);
  await g.host.sees('紅隊 沒有手機');
  await g.host.act('blHelp', { d: empty(g) });
  await next(g.host, '掀開');
  await opened();
  await next(g.host, '換下一個');
  await g.bob.sees('輪到你的隊');
  await bowl(g.bob, answer(g));
  await next(g.host, '掀開');
  await opened();
  await picks(g.host, 't:t1');

  // ---- 搶答 ----
  g = await again({ solo: true }, { n: 2, ans: 'rush', len: 5, d: 'hard' });
  await next(g.host, '開始');
  await count(g.ann, '[data-act=blBuzz]', 0);
  await stop(g);
  await count(g.ann, '[data-act=blPick]', 0);
  const boardY = () => g.bob.page.locator('.bl-board').evaluate((b) => b.getBoundingClientRect().top + scrollY);
  const y = await boardY();
  await g.bob.act('blBuzz');
  must((await boardY()) === y, '搶到之後碗移動了，手指會誤按');
  await g.tv.sees('阿寶 搶到了');
  await count(g.ann, '[data-act=blBuzz],[data-act=blPick]', 0);
  const b2 = empty(g);
  await bowl(g.bob, b2);
  await count(g.bob, '[data-act=blPick]', 0); // 選了就算
  await w.snap('搶答');
  await next(g.host, '掀開');
  await opened();
  await next(g.host, '換下一個');
  await g.bob.sees('這關不能再猜');
  await count(g.bob, '[data-act=blBuzz]', 0);
  await w.tick(3000);
  await g.ann.act('blBuzz');
  await wait(3500); // 過了搶答的時限，但搶到的人自己有 5 秒
  await count(g.ann, `[data-act=blPick][data-d="${b2}"]`, 0);
  await bowl(g.ann, answer(g));
  await next(g.host, '掀開');
  await opened();
  await picks(g.host, 'p:p1');
  await next(g.host, '下一關');
  await stop(g);
  await g.ann.act('blBuzz');
  await wait(5200); // 搶到了沒選：算答錯
  await g.ann.sees('時間到');
  await count(g.ann, '[data-act=blPick]', 0);
  await next(g.host, '換下一個');
  await g.ann.sees('這關不能再猜');
  await wait(5200); // 沒人搶
  await next(g.host, '公布');
  await g.tv.sees('黃金在這裡');

  // ---- 主持人也玩：任何分頁、投影預覽都看不到黃金 ----
  g = await again({ plays: true, solo: true }, { n: 1, ans: 'turn' });
  const { host } = g;
  await w.edit((d) => delete d.rooms.PARTY2.players.p1.by);
  await next(host, '開始');
  await host.sees('看電視');
  await wait(4500);
  await noGold(host);
  await more(host, 'tv');
  await noGold(host);
  await host.act('watch');
  await noGold(host);
  await count(host, '#focus .bl-live', 1);
  await host.tap('.fc-close');
  await shut(host);
  await stop(g);
  await noGold(host);
  await host.sees('小安 沒有手機'); // 下場玩也可以幫忙點
  await host.act('blHelp', { d: empty(g) });
  await next(host, '掀開');
  await opened();
  await next(host, '換下一個');
  await g.bob.sees('輪到你');
  await count(host, '[data-act=blPick],[data-act=blHelp]', 0);
  await alt(host, '換下一個');
  await host.sees('輪到你');
  await bowl(host, answer(g));
  await w.snap('主持人也玩');
  await next(host, '掀開');
  await opened();
  await host.sees('猜對了');
  await more(host, 'score');
  await picks(host, 'p:p3');

  // ---- 檢查找到過的：重點同一個碗、連點換下一個、搶到的人被刪 ----
  g = await again({ solo: true }, { n: 1 });
  await next(g.host, '開始');
  await stop(g);
  await bowl(g.ann, 1);
  const first = saved(g);
  await w.tick(500);
  await bowl(g.ann, 1);
  must(saved(g) === first, '重點同一個碗，先後變了');

  g = await again({ solo: true }, { n: 1, ans: 'turn' });
  await next(g.host, '開始');
  await stop(g);
  await w.tick(700); // 按鈕剛換掉的 0.6 秒不收
  await g.host.page.evaluate(() => {
    const press = () => document.querySelector('.next [data-act=blNext]').click();
    press();
    setTimeout(press, 150);
  });
  await w.tick(1000);
  must(g.play().tu === 'p2', `連點換下一個，跳到 ${g.play().tu}`);

  g = await again({ solo: true }, { n: 1, ans: 'rush', len: 5 });
  await next(g.host, '開始');
  await stop(g);
  await wait(2500);
  await g.bob.act('blBuzz');
  await wait(3000);
  await w.edit((d) => delete d.rooms.PARTY2.players.p2);
  await next(g.host, '換下一個');
  await count(g.ann, '[data-act=blBuzz]', 1);

  // ---- 沒電視：每支手機自己播，同一刻畫面一樣；聲音只從主持人手機出 ----
  g = await again({ noTv: true, solo: true }, { d: 'mad', n: 1 });
  await g.host.tap('#sound');
  await next(g.host, '開始');
  await w.tick(1500);
  await count(g.ann, '.bl-gold', 1);
  await wait(2500);
  await g.host.page.evaluate(() => (window.__heard.length = 0));
  await w.tick(2000);
  for (const d of [g.host, g.ann, g.bob]) await onTrack(g, d);
  await noGold(g.ann, g.bob);
  const whoosh = (d) => d.page.evaluate(() => window.__heard.filter((n) => n === 'whoosh.mp3').length);
  const n = await whoosh(g.host);
  must(n > 5 && n <= 17, `兩秒咻了 ${n} 聲`);
  must((await whoosh(g.ann)) === 0, '玩家手機不該出聲');
  await w.snap('沒電視換位置');
  await stop(g);
  await count(g.ann, '[data-act=blPick]', 18);
  const box = await g.ann.page.locator('[data-act=blPick]').first().boundingBox();
  must(box.width >= 44 && box.height >= 44, `碗太小：${box.width}×${box.height}`);
  await bowl(g.ann, answer(g));
  await next(g.host, '掀開');
  await opened();
  await g.bob.sees('小安 猜對了');
  await picks(g.host, 'p:p1');
  // 換遊戲、結束：動畫不留著
  await next(g.host, '再玩一次');
  await wait(4500);
  await endGame(w, g, ['cf']);
  await count(g.ann, '.bl-live', 0);
};
