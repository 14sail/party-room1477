// 規則測試共用：一間房、幾個人，直接拿 firebase-rules.json 判斷寫不寫得進，不用開瀏覽器。
const { FakeDb } = require('./fake-db.cjs');

const R = 'rooms/ABCDEF/';

// room(play, app, open, more)：play 是這一局的欄位，more 蓋掉房間其他資料；回傳 go(說明, 該不該過, 時間, 誰, 寫入)
// 寫入的路徑從房間算起，開頭是 / 的從最上層算起；go.db 是那份假資料庫
module.exports = (rules) => {
  const result = { count: 0, wrong: [] };
  const room = (play, app, open = true, more = {}) => {
    let t = 0;
    const db = new FakeDb(rules, () => t);
    db.data = {
      admins: { boss: true },
      rooms: {
        ABCDEF: {
          info: { name: '測試', date: '2026-01-10', open },
          joined: { u1: 'k', u2: 'k' },
          hosts: { h1: { t: 1 } },
          players: {
            p1: { n: 'A', o: 1, by: 'u1' },
            p2: { n: 'B', o: 2, by: 'u2' },
            p3: { n: 'C', o: 3, by: 'h1' },
            p4: { n: 'D', o: 4, by: 'out' },
          },
          play: { [app]: play },
          ...more,
        },
      },
    };
    const go = (name, want, at, uid, writes) => {
      t = at;
      result.count++;
      let got = true;
      try {
        db.write(
          uid,
          Object.fromEntries(Object.entries(writes).map(([k, v]) => [k[0] === '/' ? k.slice(1) : R + k, v])),
        );
      } catch (e) {
        if (e.code !== 'PERMISSION_DENIED') throw e;
        got = false;
      }
      if (got !== want) result.wrong.push(name + (want ? '，應該可以卻被擋' : '，應該被擋卻寫得進'));
    };
    return Object.assign(go, { db });
  };
  return { room, result };
};

// 房間資料：勾選的角色、主持人邀請碼、入場碼、名字、分數、禮物、按停、紀念版
module.exports.check = (rules) => {
  const { room, result } = module.exports(rules);
  const go = room({}, 'blink');
  const chars = (v) => ({ 'info/chars': v });
  go('管理者勾角色', true, 1, 'boss', chars('lin,mei'));
  go('管理者只勾一位', true, 1, 'boss', chars('di'));
  for (const v of ['', 'lin,', ',lin', 'lin,,mei', 'lin mei', 'Lin', 'a', '<b>', true, Array(21).fill('lin').join()])
    go(`角色格式錯 ${v}`, false, 1, 'boss', chars(v));
  for (const [who, uid] of [
    ['主持人', 'h1'],
    ['玩家', 'u1'],
    ['沒進房的人', 'out'],
  ]) {
    go(`${who}勾角色`, false, 1, uid, chars('lin'));
    go(`${who}清掉角色`, false, 1, uid, chars(null));
  }
  go('管理者全部取消', true, 1, 'boss', chars(null));

  const same = (name, got, want) => {
    result.count++;
    if (got !== want) result.wrong.push(name + (want ? '，應該讀得到' : '，不該讀得到'));
  };
  const INV = 'abcdefghijklmnop';
  const T = 1e12; // 發邀請碼的時間
  const NOW = { '.sv': 'timestamp' };

  // 主持人邀請碼：憑有效的碼才能當主持人，玩家讀不到碼
  const start = () => {
    const g = room({}, 'blink');
    g.db.data.hostInvites = { ABCDEF: { [INV]: { t: T } } };
    g.db.data.roomKeys = { ABCDEF: 'k' };
    return g;
  };
  const host = (uid, code, more = {}) => ({
    ...(code ? { [`/hostClaims/ABCDEF/${uid}`]: code } : {}),
    [`hosts/${uid}`]: { t: NOW, play: false, ...more },
  });
  let h = start();
  h('沒有碼當主持人', false, T, 'u1', host('u1'));
  h('亂猜的碼當主持人', false, T, 'u1', host('u1', 'x'.repeat(16)));
  h('過期的碼當主持人', false, T + 6048e5, 'u1', host('u1', INV));
  h('幫別人當主持人', false, T, 'u1', host('u2', INV));
  h('把碼寫進房間', false, T, 'u1', host('u1', INV, { token: INV }));
  h('有碼當主持人', true, T, 'u1', host('u1', INV));
  for (const p of ['hostClaims', 'hostClaims/ABCDEF', 'hostClaims/ABCDEF/u1', 'hostInvites/ABCDEF']) {
    for (const uid of ['u1', 'u2', 'h1']) same(`${uid} 讀 ${p}`, h.db.canRead(uid, p), false);
  }
  same('管理者讀 hostClaims', h.db.canRead('boss', 'hostClaims'), true);
  if (JSON.stringify(h.db.get('rooms')).includes(INV)) result.wrong.push('房間資料裡看得到邀請碼');
  h('收回主持人', true, T, 'boss', { 'hosts/u1': null });
  h('作廢邀請碼', true, T, 'boss', { [`/hostInvites/ABCDEF/${INV}`]: null });
  h('被收回又作廢，憑舊的 claim 回來', false, T, 'u1', host('u1'));
  h('被收回又作廢，再寫一次舊碼', false, T, 'u1', host('u1', INV));
  h = start();
  h.db.data.rooms.ABCDEF.info.open = false;
  h('房間關了當主持人', false, T, 'u1', host('u1', INV));
  h = start();
  h.db.data.rooms.ABCDEF.hosts.h1.token = INV;
  h('舊資料還有 token 的主持人改下場', true, T, 'h1', { 'hosts/h1/play': true });
  h('改掉舊的 token', false, T, 'boss', { 'hosts/h1/token': 'x'.repeat(16) });

  // 入場碼：進了房的（主持人、玩家、電視）讀得到最新的
  same('玩家讀入場碼', h.db.canRead('u1', 'roomKeys/ABCDEF'), true);
  same('主持人讀入場碼', h.db.canRead('h1', 'roomKeys/ABCDEF'), true);
  same('沒進房讀入場碼', h.db.canRead('out', 'roomKeys/ABCDEF'), false);
  same('玩家讀全部入場碼', h.db.canRead('u1', 'roomKeys'), false);

  // 已經有人的名字不能直接蓋掉
  h('主持人蓋掉別人的名字', false, 1, 'h1', { 'players/p3/by': null, 'players/p1/by': 'h1' });
  h('玩家蓋掉別人的名字', false, 1, 'u1', { 'players/p2/by': 'u1' });
  h('主持人放開名字', true, 1, 'h1', { 'players/p1/by': null });
  h('放開後換成這個名字', true, 1, 'h1', { 'players/p3/by': null, 'players/p1/by': 'h1' });

  // 整隊加分記下當時的隊員
  const log = (m) => ({ 'log/a': { to: 't0', k: 't', d: 50, at: 1, m } });
  h('記 40 位隊員', true, 1, 'h1', log(Array(40).fill('-Nabcdefghijklmnopqr').join()));
  h('隊伍沒有人', true, 1, 'h1', log(''));
  h('隊員不是字串', false, 1, 'h1', log(1));

  // 禮物：送出就不能改，主持人可以清掉
  const gift = (v) => ({ 'gifts/p2': v });
  h('寫禮物', true, 1, 'u2', gift('一'));
  h('改禮物', false, 1, 'u2', gift('二'));
  h('自己刪禮物', false, 1, 'u2', gift(null));
  h('主持人清掉禮物', true, 1, 'h1', gift(null));
  h('清掉後重寫', true, 1, 'u2', gift('二'));

  // 刪掉的房間不能再寫出空殼
  h('主持人改有電視', true, 1, 'h1', { 'info/tv': true });
  h('刪房', true, 1, 'boss', { '/rooms/ABCDEF': null });
  h('刪房後勾角色', false, 1, 'boss', chars('lin'));
  h('刪房後關閉', false, 1, 'boss', { 'info/open': false });

  // 按停：要寫這一局的開始時間，上一局排隊的才不會算進來
  const hit = (st) => ({ 'play/stop/hit/u1': { p: 'p1', ms: 5000, ...(st ? { st } : {}) } });
  h = room({ st: 200 }, 'stop');
  h('上一局的按停', false, 300, 'u1', hit(100));
  h('沒寫是哪一局', false, 300, 'u1', hit());
  h('這一局的按停', true, 300, 'u1', hit(200));

  // 紀念版只能讀
  h.db.data.game = { players: { a: { n: 'x', o: 1 } }, log: { l: { p: 'a', d: 5 } } };
  same('讀紀念版', h.db.canRead(null, 'game'), true);
  for (const uid of [null, 'u1', 'boss']) {
    h('刪紀念版名單', false, 1, uid, { '/game/players': null });
    h('加紀念版分數', false, 1, uid, { '/game/log/m': { p: 'a', d: 5 } });
    h('改紀念版畫面', false, 1, uid, { '/game/focus': { p: 'board', t: 1 } });
    h('改紀念版遊戲', false, 1, uid, { '/game/play/rice/qa': 1 });
  }
  return result;
};
