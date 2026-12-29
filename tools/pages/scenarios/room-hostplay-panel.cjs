// 主持人＋玩家的面板：開著時後面的頁面不能碰，怎麼收都要放開；選形象、橫放（ISSUES.md FE-25）
const { ROOM, startGame, more, shut } = require('../room-setup.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

module.exports = async (w) => {
  let g;
  const again = async (id, opt = {}) => {
    await w.close();
    w.devices = [];
    g = await startGame(w, id, {}, { plays: true, solo: true, ...opt });
  };
  // 面板開著：頁首、分頁、頁面、主持列都碰不到，焦點在面板裡；怎麼關都要放開
  await again('stop');
  const behind = () =>
    g.host.page.evaluate(() => [
      ...['header', '#nav', '.play', '.host-bar'].map((s) => {
        const el = document.querySelector(s);
        return el ? !!el.closest('[inert]') : '沒有';
      }),
      !!document.querySelector('.sheet')?.contains(document.activeElement),
    ]);
  const free = async (what) =>
    must(!(await g.host.page.locator('body > [inert], #app > [inert]').count()), `${what}，頁面還鎖著`);
  await more(g.host, 'score');
  must((await behind()).join() === 'true,true,true,true,true', `面板後面沒鎖住：${await behind()}`);
  await g.host.page.focus('[data-act=pick]');
  await w.edit((d) => delete d.rooms[ROOM].players.p1); // 按過的那顆不見了
  must((await behind())[4], '重畫後焦點跑到面板外');
  await shut(g.host);
  await free('按叉叉');
  await g.host.tap('.host-bar .help-btn');
  await g.host.page.keyboard.press('Escape');
  await w.tick(100);
  await free('按 Esc');
  await more(g.host, 'score');
  await w.edit((d) => (d.rooms[ROOM].hosts.host.play = false));
  await free('不下場玩了');
  await w.edit((d) => (d.rooms[ROOM].hosts.host.play = true));
  await more(g.host, 'tv');
  await w.edit((d) => (d.rooms[ROOM].show.cur = null));
  await free('遊戲結束');

  // 遊戲中才選名字、沒選形象：遊戲結束後還是遊戲清單
  await w.edit((d) => {
    d.rooms[ROOM].show.cur = { g: 'a:stop', t: w.time };
    delete d.rooms[ROOM].players.p3.by;
    delete d.rooms[ROOM].players.p3.av;
  });
  await g.host.act('iam', { id: 'p3' });
  await w.edit((d) => (d.rooms[ROOM].show.cur = null));
  await g.host.sees('這場的遊戲');
  await g.host.notSees('選一個形象');

  // 橫放：標題藏起來，自己的名字和聲音還按得到，也沒有壓到分頁
  await again('dg', { noTv: true });
  await g.host.page.setViewportSize({ width: 667, height: 375 });
  const hit = await g.host.page.evaluate(() =>
    ['.me-btn', '#sound', '#tabs .tab:last-child'].map((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      const on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!on && !!on.closest(s);
    }),
  );
  must(hit.every(Boolean), `橫放按不到：${hit}`);
  await g.host.tap('.me-btn');
  await g.host.sees('不玩了');
  await w.snap('橫放');
};
