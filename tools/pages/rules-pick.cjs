// 千萬別眨眼的選碗與搶答規則：直接拿 firebase-rules.json 判斷，不用開瀏覽器。
// 回傳不符的項目，由 tools/regress.cjs 跑。
const { FakeDb } = require('./fake-db.cjs');

const OP = 100000;
const LIM = OP + 5000;
const NOW = { '.sv': 'timestamp' };
const R = 'rooms/ABCDEF/';

module.exports = (rules) => {
  const wrong = [];
  let count = 0;

  // play = 這一局的欄位；回傳 go(說明, 該不該過, 時間, 誰, 寫入)
  const room = (play, app = 'blink', open = true) => {
    let t = 0;
    const db = new FakeDb(rules, () => t);
    db.data = {
      rooms: {
        ABCDEF: {
          info: { open },
          joined: { u1: 'k', u2: 'k' },
          hosts: { h1: { token: 'x', t: 1 } },
          players: { p1: { n: 'A', o: 1, by: 'u1' }, p2: { n: 'B', o: 2, by: 'u2' }, p3: { n: 'C', o: 3, by: 'h1' }, p4: { n: 'D', o: 4, by: 'out' } },
          play: { [app]: play },
        },
      },
    };
    const go = (name, want, at, uid, writes) => {
      t = at;
      count++;
      let got = true;
      try {
        db.write(uid, Object.fromEntries(Object.entries(writes).map(([k, v]) => [R + k, v])));
      } catch (e) {
        if (e.code !== 'PERMISSION_DENIED') throw e;
        got = false;
      }
      if (got !== want) wrong.push(name + (want ? '，應該可以卻被擋' : '，應該被擋卻寫得進'));
    };
    return go;
  };
  const pick = (uid, p, b, more = {}, q = '2_0') => ({ [`play/blink/pick/${q}/${uid}`]: { p, b, at: NOW, ...more } });
  const buzz = (uid, p, q = '2_0', app = 'blink') => ({ [`play/${app}/buzz/${q}/${uid}`]: { p, at: NOW } });
  const base = { q: '2_0', qi: '2_0', op: OP, qt: OP - 6500 };

  let go = room({ ...base, len: 5000, lim: LIM });
  go('還沒停就選', false, OP - 1, 'u1', pick('u1', 'p1', 3));
  go('主持人下場，還沒停就選', false, OP - 1, 'h1', pick('h1', 'p3', 3));
  go('停下來選碗', true, OP, 'u1', pick('u1', 'p1', 0));
  go('最後一刻改答案', true, LIM, 'u1', pick('u1', 'p1', 17));
  go('主持人下場選碗', true, LIM, 'h1', pick('h1', 'p3', 3));
  go('超過時間才選', false, LIM + 1, 'u2', pick('u2', 'p2', 3));
  go('超過時間改答案', false, LIM + 1, 'u1', pick('u1', 'p1', 3));
  go('超過時間只改碗那一格', false, LIM + 1, 'u1', { 'play/blink/pick/2_0/u1/b': 3 });
  go('主持人下場，超過時間改答案', false, LIM + 1, 'h1', pick('h1', 'p3', 4));
  go('只改碗、不更新時間', false, OP + 9, 'u1', { 'play/blink/pick/2_0/u1/b': 3 });
  go('寫別人的 uid', false, OP, 'u1', pick('u2', 'p1', 3));
  go('主持人寫別人的 uid', false, OP, 'h1', pick('u2', 'p3', 3));
  go('用別人的名字', false, OP, 'u1', pick('u1', 'p2', 3));
  go('沒進房', false, OP, 'out', pick('out', 'p4', 3));
  for (const b of [18, -1, 1.5, '3']) go('碗是 ' + JSON.stringify(b), false, OP, 'u1', pick('u1', 'p1', b));
  go('多的欄位', false, OP, 'u1', pick('u1', 'p1', 3, { x: 1 }));
  go('自己填時間', false, OP + 9, 'u1', pick('u1', 'p1', 3, { at: OP }));
  go('別的 q', false, OP, 'u1', pick('u1', 'p1', 3, {}, '1_0'));
  go('刪掉答案', false, OP, 'u1', { 'play/blink/pick/2_0/u1': null });
  go('主持人清掉這一局', true, OP, 'h1', { 'play/blink': null });

  go = room({ ...base, rv: { '2_0': true } });
  go('已掀開還選', false, OP, 'u1', pick('u1', 'p1', 3));
  go('已掀開還搶', false, OP, 'u1', buzz('u1', 'p1'));
  go = room(base, 'blink', false);
  go('房間關了還選', false, OP, 'u1', pick('u1', 'p1', 3));
  go = room(base);
  go('不限時，很久以後選', true, OP + 9e6, 'u1', pick('u1', 'p1', 3));

  go = room({ ...base, rush: true, len: 5000, lim: LIM });
  go('還沒停就搶', false, OP - 1, 'u1', buzz('u1', 'p1'));
  go('沒搶就選', false, OP, 'u1', pick('u1', 'p1', 3));
  go('時限最後一刻搶', true, LIM, 'u1', buzz('u1', 'p1'));
  go('超過時限才搶', false, LIM + 1, 'u2', buzz('u2', 'p2'));
  go('主持人下場，超過時限才搶', false, LIM + 1, 'h1', buzz('h1', 'p3'));
  go('別人搶到，自己沒搶就選', false, LIM, 'u2', pick('u2', 'p2', 3));
  go('搶到後在秒數內選', true, LIM + 5000, 'u1', pick('u1', 'p1', 3));
  go('搶答改答案', false, LIM + 5000, 'u1', pick('u1', 'p1', 4));
  go = room({ ...base, rush: true, len: 5000, lim: LIM });
  go('搶到', true, OP, 'u1', buzz('u1', 'p1'));
  go('搶到後太久才選', false, OP + 5001, 'u1', pick('u1', 'p1', 3));
  go = room({ ...base, rush: true });
  go('不限時搶答', true, OP + 9e6, 'u1', buzz('u1', 'p1'));
  go('不限時搶到後選', true, OP + 18e6, 'u1', pick('u1', 'p1', 3));

  // 我畫我猜、就你最會算：qi 是數字，沒有 lim
  for (const app of ['dg', 'c24']) {
    go = room({ qi: 1, qt: OP - 6500 }, app);
    go(app + ' 還沒開放就搶', false, OP - 1, 'u1', buzz('u1', 'p1', '1', app));
    go(app + ' 搶別題', false, OP, 'u1', buzz('u1', 'p1', '0', app));
    go(app + ' 搶答', true, OP + 9e6, 'u1', buzz('u1', 'p1', '1', app));
    go(app + ' 搶第二次', false, OP + 9e6, 'u1', buzz('u1', 'p1', '1', app));
  }
  return { count, wrong };
};
