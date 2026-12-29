// 規則測試共用：一間房、幾個人，直接拿 firebase-rules.json 判斷寫不寫得進，不用開瀏覽器。
const { FakeDb } = require('./fake-db.cjs');

const R = 'rooms/ABCDEF/';

// room(play, app, open, more)：play 是這一局的欄位，more 蓋掉房間其他資料；回傳 go(說明, 該不該過, 時間, 誰, 寫入)
module.exports = (rules) => {
  const result = { count: 0, wrong: [] };
  const room = (play, app, open = true, more = {}) => {
    let t = 0;
    const db = new FakeDb(rules, () => t);
    db.data = {
      admins: { boss: true },
      rooms: {
        ABCDEF: {
          info: { open },
          joined: { u1: 'k', u2: 'k' },
          hosts: { h1: { token: 'x', t: 1 } },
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
    return (name, want, at, uid, writes) => {
      t = at;
      result.count++;
      let got = true;
      try {
        db.write(uid, Object.fromEntries(Object.entries(writes).map(([k, v]) => [R + k, v])));
      } catch (e) {
        if (e.code !== 'PERMISSION_DENIED') throw e;
        got = false;
      }
      if (got !== want) result.wrong.push(name + (want ? '，應該可以卻被擋' : '，應該被擋卻寫得進'));
    };
  };
  return { room, result };
};

// 房間設定：這間房勾選的角色只有管理者能改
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
  return result;
};
