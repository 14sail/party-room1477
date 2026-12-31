// 投影不擋人：沒電視開始遊戲、分隊動畫、遊戲中重新整理；換遊戲要按兩下、下場的主持人交禮物、分隊的音樂
const { ROOM, LINK, seed, user, openHost, openPlayer, startGame } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const covered = (d) => d.page.evaluate(() => !document.querySelector('#focus').hidden);
const tabOf = (d) =>
  d.page.evaluate(() => (document.querySelector('.tab[aria-current]') || { dataset: {} }).dataset.tab);
const heard = (d) => d.page.evaluate(() => window.__heard.splice(0).join(' '));
// 停下來的聲音也記；slow 是音檔要載多久
const listen = (d, slow = 0) =>
  d.page.evaluate((ms) => {
    window.AudioContext = class extends window.AudioContext {
      currentTime = 0;
      createGain = () => ({ gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} });
      createBufferSource = (
        (make) => () =>
          Object.assign(make(), {
            stop() {
              window.__heard.push(`停${this.loop ? '循環' : ''}${this.buffer}`);
            },
          })
      )(this.createBufferSource);
    };
    const get = window.fetch;
    window.fetch = (u, o) =>
      /\.mp3$/.test(u) ? new Promise((r) => setTimeout(r, ms)).then(() => get(u, o)) : get(u, o);
  }, slow);

module.exports = async (w) => {
  const room = () => w.db.data.rooms[ROOM];
  const shut = async () => {
    await w.close();
    w.devices = [];
  };
  const noTv = (more) => {
    seed(w, more);
    room().info.tv = false;
    room().info.gift = true;
  };

  // 沒電視：不管投影停在哪一頁，換遊戲、設定、開始都不能蓋住玩家手機
  noTv({ lineup: { 0: 'a:stop', 1: 'a:boom', 2: 'l:ox', 3: 'a:rice' } });
  let host = await openHost(w);
  let ann = await openPlayer(w, 'ann');
  await host.tap('[data-tab=game]');
  for (const p of ['qr', 'text', 'gift', 'board']) {
    await host.act('fcGo', { id: p });
    must(await covered(ann), `${p} 沒有投影到玩家手機`);
    await host.act('startGame', { id: 'a:stop' });
    must(!(await covered(ann)), `投影停在 ${p}，換遊戲後蓋住玩家手機`);
    await host.act('fcGo', { id: p }); // 換了遊戲才放的，按開始也要讓開
    await host.act('stpStart');
    await w.tick(3300);
    await ann.tap('.stp-btn');
    await host.act('stpOpen');
    await host.sure('endGame');
  }
  await host.act('fcGo', { id: 'intro' }).catch(() => {});
  await host.act('startGame', { id: 'a:boom' });
  await host.act('bmPlace');
  must(!(await covered(ann)), '轟隆隆擺船時被蓋住');
  await w.snap('擺船');
  await host.act('bmStop').catch(() => {});
  await host.sure('endGame');
  // 有畫面的實體遊戲：手機跟著放那個遊戲；沒有畫面的停止投影，直接看說明
  await host.act('fcGo', { id: 'text' });
  await host.act('startGame', { id: 'a:rice' });
  must(room().focus.p === 'game', '附畫面的遊戲沒有換成遊戲畫面');
  await host.act('startGame', { id: 'l:ox' });
  must(!room().focus && !(await covered(ann)), '實體遊戲開始後還蓋著');
  must((await tabOf(ann)) === 'game', '實體遊戲開始後沒有停在遊戲分頁');
  await ann.sees('先連成一條線');
  await shut();

  // 遊戲進行中重新整理：直接到遊戲分頁，不先擋選形象；之後自己切分頁不搶
  noTv({ lineup: { 0: 'a:stop', 1: 'l:ox' } });
  delete room().players.p2.av;
  delete room().players.p3.by;
  host = await openHost(w);
  let bob = await openPlayer(w, 'bob');
  await bob.sees('選一個形象'); // 沒開遊戲照舊
  await host.tap('[data-tab=game]');
  for (const [id, see] of [
    ['l:ox', '先連成一條線'],
    ['a:stop', '停！'],
  ]) {
    await host.act('startGame', { id });
    if (id === 'a:stop') await host.act('stpStart');
    await w.tick(3300);
    await bob.page.reload();
    await w.tick(500);
    must((await tabOf(bob)) === 'game', `${id} 進行中重新整理，沒有到遊戲分頁`);
    await bob.sees(see);
    await bob.notSees('選一個形象');
  }
  await bob.tap('[data-tab=score]');
  await w.edit((d) => (d.rooms[ROOM].players.p4.n = '大衛'));
  must((await tabOf(bob)) === 'score', '自己切走分頁後又被搶回來');
  const cat = await w.open('cat', LINK);
  await cat.act('iam', { id: 'p3' }); // 晚進來的
  must((await tabOf(cat)) === 'game', '晚進來選完名字，沒有到遊戲分頁');
  await cat.sees('停！');
  await host.act('stpOpen');
  await host.sure('endGame');
  await cat.sees('選一個形象');
  await shut();

  // 玩到一半換別的遊戲：按兩下才換，第一下不動
  const g = await startGame(w, 'stop', { lineup: { 0: 'a:stop', 1: 'l:ox' } });
  await g.host.act('stpStart');
  await w.tick(3300);
  await g.host.act('startGame', { id: 'l:ox' });
  must(g.room().show.cur.g === 'a:stop', '玩到一半，按一下就換遊戲');
  await g.host.sees('確定換');
  await w.snap('確定換');
  await w.tick(500);
  await g.host.act('startGame', { id: 'l:ox' });
  must(g.room().show.cur.g === 'l:ox', '按兩下也沒換');
  await shut();

  // 下場玩的主持人：禮物分頁寫得了自己的句子，看不到別人的
  noTv({ gifts: { p1: '冬天的好朋友' } });
  room().hosts.host.play = true;
  Object.assign(room().players.p3, { by: 'host', av: 'EggBoy' });
  host = await openHost(w);
  await host.tap('[data-tab=gift]');
  await host.sees('已交 1 / 4');
  await host.type('#f-gift', '會發光');
  await host.tap('送出');
  must(room().gifts.p3 === '會發光', '主持人的句子沒存到');
  await host.sees('會發光', '還沒公布', '已交 2 / 4');
  await host.notSees('冬天的好朋友', '等主持人');
  await w.snap('主持人交禮物');
  await shut();

  // 沒電視的隨機分隊：聲音從主持人手機出，音樂循環到演完；演完才選名字的人不被蓋住
  noTv({ lineup: { 0: 'a:stop' } });
  const p = room().players;
  for (let i = 5; i < 31; i++) p[`p${i}`] = { n: `人${i}`, o: i };
  host = await openHost(w);
  await listen(host, 2000);
  await host.tap('#sound');
  must(!(await heard(host)).includes('ding'), '音檔還沒載好就播了');
  await w.tick(2100);
  must((await heard(host)).includes('ding'), '第一次打開聲音沒有叮一聲');
  ann = await openPlayer(w, 'ann');
  await host.tap('[data-tab=setup]');
  await host.act('drawTeams');
  await w.tick(5000);
  let h = await heard(host);
  must(/march.*tap/.test(h), `主持人手機沒有分隊的聲音：${h}`);
  must((await heard(ann)) === '', '玩家手機不該出聲');
  bob = await openPlayer(w, 'bob');
  must(await covered(bob), '還在演的時候進來要看得到');
  await w.tick(43000); // 30 個人約 50 秒，比音樂的 42 秒長
  h = await heard(host);
  must(!h.includes('停'), '還沒演完音樂就停了');
  must((h.match(/ding/g) || []).length > 25, `點名的叮太少：${h}`);
  await ann.notSees('分好了');
  await w.tick(4000);
  await ann.sees('分好了'); // 看著演完的人留在結果
  h = await heard(host);
  must(/停循環march.*fanfare/.test(h) && h.match(/fanfare/g).length === 1, `演完的聲音不對：${h}`);
  await bob.page.reload();
  const cat2 = await w.open('cat', LINK);
  await cat2.act('iam', { id: 'p3' });
  for (const d of [bob, cat2]) must(!(await covered(d)), `${d.name} 演完才進來，還被「分好了！」蓋住`);
  // 再抽一次，演到一半：關掉聲音就停；換遊戲不蓋住
  await host.act('drawTeams');
  await w.tick(3000);
  must((await heard(host)).includes('march'), '第二次分隊沒有音樂');
  await host.tap('#sound');
  must((await heard(host)).includes('停循環march'), '關掉聲音，音樂還在');
  await host.tap('#sound');
  await host.act('drawTeams');
  await w.tick(3000);
  await heard(host);
  await host.tap('[data-tab=game]');
  await host.act('startGame', { id: 'a:stop' });
  must((await heard(host)).includes('停循環march'), '離開分隊畫面，音樂還在');
  must(!(await covered(ann)), '分隊動畫蓋住遊戲');
  await w.tick(5000);
  must(!/tap|ding/.test(await heard(host)), '離開分隊畫面，還在播點名的聲音');
  await shut();

  // 有電視：聲音只從電視出、只播一次。分隊後刪掉一個人，重開的電視不能把別人放錯隊
  seed(w);
  host = await openHost(w);
  const tv = await w.open('tv', LINK, {
    width: 1280,
    height: 720,
    user: user('tv'),
    store: { [`room-tv-${ROOM}`]: '1' },
  });
  await listen(tv);
  await tv.tap('.tv-gate');
  await host.tap('[data-tab=setup]');
  await host.act('drawTeams');
  await w.tick(10000);
  h = await heard(tv);
  for (const n of [' march.mp3', 'fanfare']) must(h.split(n).length === 2, `電視的 ${n} 不是播一次：${h}`);
  must((await heard(host)) === '', '有電視時主持人手機不該出聲');
  await host.sure('dropPlayer', { id: room().show.draw.order.split(',')[0] });
  await tv.page.reload();
  await w.tick(500);
  await tv.tap('.tv-gate');
  const shown = await tv.page.evaluate(() =>
    [...document.querySelectorAll('.dr-side')].flatMap((s) =>
      [...s.querySelectorAll('li b')].map((b) => b.innerText + s.querySelector('ol').dataset.t),
    ),
  );
  const real = Object.values(room().players).map((x) => x.n + x.team);
  must(shown.sort().join() === real.sort().join(), `分隊畫面是 ${shown}，實際是 ${real}`);
  await w.snap('重開的電視');

  // 電視晚一點才收到：配樂還是要有
  await heard(tv);
  await w.edit((d) => {
    const r = d.rooms[ROOM];
    r.show.draw.t = w.time - 600;
    r.focus = { ...r.focus, p: 'draw', t: w.time };
  });
  await w.tick(500);
  must((await heard(tv)).includes('march'), '晚收到分隊就沒有配樂');
};
