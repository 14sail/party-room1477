// 轟隆隆的規則：擺船、開始、開砲、記號、提早結束。由 tools/regress.cjs 跑。
const rulesRoom = require('./rules-room.cjs');

const T0 = 100000;
const NOW = { '.sv': 'timestamp' };
const B = 'play/boom/';
const LENS = { 8: [4, 3, 3, 2], 10: [5, 4, 3, 3, 2] };

// 船隊：places = [[船頭格, 方向 0 橫 1 直], …]
const fleet = (n, places, more = {}) => {
  const b = {};
  const m = {};
  places.forEach(([c, d], k) => {
    const l = LENS[n][k];
    b[k] = { c, d, l };
    for (let i = 0; i < l; i++) m[c + i * (d ? n : 1)] = k;
  });
  return { b, m, ...more };
};
// 8×8：每艘都從最左邊橫放，在第 0～3 排
const ROWS = [
  [0, 0],
  [8, 0],
  [16, 0],
  [24, 0],
];
const F = (more) => fleet(8, ROWS, more);
const SHIP_CELLS = [0, 1, 2, 3, 8, 9, 10, 16, 17, 18, 24, 25];

const shot = (i, s, c, h0, h1, more = {}) => ({
  [`${B}shot/${i}`]: { i, s, p: s ? 'p2' : 'p1', c, w: 0, h0, h1, at: NOW, ...more },
  [`${B}dot/${s}_${c}`]: i,
});
const start = (s = 1) => ({ [B + 'shot/0']: { i: 0, s, c: -1, w: 0, h0: 0, h1: 0, at: NOW } });

module.exports = (rules) => {
  const { room: make, result } = rulesRoom(rules);
  const room = (play, more, open) => make(play, 'boom', open, more);
  const duel = { t: 1, n: 8, how: 'turn', again: true, sides: { 0: { k: 'p', id: 'p1' }, 1: { k: 'p', id: 'p2' } } };
  const ready = { ...duel, fleet: { 0: F({ ok: true }), 1: F({ ok: true }) } };
  const put = (s, v) => ({ [`${B}fleet/${s}`]: v });

  // ---- 擺船 ----
  let go = room(duel);
  go('主持人寫好設定重開', true, T0, 'h1', { 'play/boom': { ...duel, t: 2 } });
  go('擺自己的船', true, T0, 'u1', put(0, F({ p: 'p1' })));
  go(
    '重擺',
    true,
    T0,
    'u1',
    put(
      0,
      fleet(
        8,
        [
          [4, 0],
          [40, 1],
          [41, 1],
          [62, 0],
        ],
        { p: 'p1' },
      ),
    ),
  );
  go('擺對方的船', false, T0, 'u1', put(1, F({ p: 'p1' })));
  go('沒進房擺船', false, T0, 'out', put(0, F({ p: 'p4' })));
  go('主持人幫忙擺', true, T0, 'h1', put(1, F()));
  for (const [name, places] of [
    [
      '橫的超出右邊',
      [
        [5, 0],
        [8, 0],
        [16, 0],
        [24, 0],
      ],
    ],
    [
      '直的超出下面',
      [
        [40, 1],
        [1, 0],
        [9, 0],
        [24, 0],
      ],
    ],
    [
      '船頭是小數',
      [
        [0.5, 0],
        [8, 0],
        [16, 0],
        [24, 0],
      ],
    ],
    [
      '方向不對',
      [
        [0, 2],
        [8, 0],
        [16, 0],
        [24, 0],
      ],
    ],
    [
      '兩艘重疊',
      [
        [0, 0],
        [1, 1],
        [16, 0],
        [24, 0],
      ],
    ],
    [
      '少一艘',
      [
        [0, 0],
        [8, 0],
        [16, 0],
      ],
    ],
  ])
    for (const uid of ['u1', 'h1']) go(name + '（' + uid + '）', false, T0, uid, put(0, fleet(8, places)));
  const short = F();
  short.b[0].l = 3;
  go('船的長度不對', false, T0, 'u1', put(0, short));
  const hole = F();
  delete hole.m[3];
  go('船格沒有標滿', false, T0, 'u1', put(0, hole));
  go('多一艘', false, T0, 'u1', put(0, { b: { ...F().b, 4: { c: 40, d: 0, l: 2 } }, m: { ...F().m, 40: 4, 41: 4 } }));
  go('兩邊沒都好就開始', false, T0, 'h1', start());
  go('按好了', true, T0, 'u1', { [B + 'fleet/0/ok']: true });
  go('好了之後重擺', false, T0, 'u1', put(0, F({ p: 'p1' })));
  go('好了之後取消', false, T0, 'u1', { [B + 'fleet/0/ok']: null });
  go('好了之後刪掉', false, T0, 'u1', put(0, null));
  go('好了之後主持人改', false, T0, 'h1', put(0, F()));
  go('主持人清掉讓他重擺', true, T0, 'h1', put(0, null));
  go('再擺一次', true, T0, 'u1', put(0, F({ p: 'p1', ok: true })));
  go('只有一邊好就開始', false, T0, 'h1', start());
  go('主持人幫忙擺好', true, T0, 'h1', put(1, F({ ok: true })));
  go('玩家自己開始', false, T0, 'u1', start());
  go('主持人開始', true, T0, 'h1', start());
  go('開始後主持人改船', false, T0, 'h1', put(0, F({ ok: true })));
  go('再一局：整份換新，順便幫沒手機的擺好', true, T0, 'h1', {
    'play/boom': { ...duel, t: 3, fleet: { 1: F({ ok: true }) } },
  });

  go = room({ ...duel, n: 10 });
  const ten = [
    [0, 0],
    [10, 0],
    [20, 0],
    [30, 0],
    [98, 0],
  ];
  go('10×10 擺船', true, T0, 'u1', put(0, fleet(10, ten, { p: 'p1' })));
  go(
    '10×10 直的貼邊',
    true,
    T0,
    'u1',
    put(
      0,
      fleet(
        10,
        [
          [59, 1],
          [68, 1],
          [77, 1],
          [76, 1],
          [0, 1],
        ],
        { p: 'p1' },
      ),
    ),
  );
  go('10×10 只擺四艘', false, T0, 'u1', put(0, fleet(10, ten.slice(0, 4), { p: 'p1' })));

  // ---- 隊伍擺船：t1 有 p1、p3，t2 有 p2 ----
  const ply = (p) => ({ n: 'x', o: 1, ...p });
  const teamRoom = (cap) => ({
    joined: { u1: 'k', u2: 'k', u3: 'k', u5: 'k' },
    players: {
      p1: ply({ by: 'u1', team: 't1' }),
      p2: ply({ by: 'u2', team: 't2' }),
      p3: ply({ by: 'u3', team: 't1' }),
      p5: ply({ by: 'u5' }),
      p6: ply({ team: 't1' }),
    },
    teams: { t1: { n: 'X', o: 0, ...(cap && { cap }) }, t2: { n: 'Y', o: 1 } },
  });
  const team = { ...duel, sides: { 0: { k: 't', id: 't1' }, 1: { k: 't', id: 't2' } } };
  go = room(team, teamRoom('p1'));
  go('有小隊長，隊員擺', false, T0, 'u3', put(0, F({ p: 'p3' })));
  go('小隊長擺', true, T0, 'u1', put(0, F({ p: 'p1' })));
  go = room(team, teamRoom());
  go('沒寫是誰擺的', false, T0, 'u3', put(0, F()));
  go('用隊友的名字擺', false, T0, 'u3', put(0, F({ p: 'p1' })));
  go('沒小隊長，第一個隊員擺', true, T0, 'u3', put(0, F({ p: 'p3' })));
  go('第二個隊員再擺', false, T0, 'u1', put(0, F({ p: 'p1' })));
  go('擺的人不在了', true, T0, 'h1', { 'players/p3/by': null });
  go('換隊友擺', true, T0, 'u1', put(0, F({ p: 'p1' })));
  go('別隊的人擺', false, T0, 'u2', put(0, F({ p: 'p2' })));
  go('沒分到隊的人擺', false, T0, 'u5', put(0, F({ p: 'p5' })));
  go = room(team, teamRoom('p6'));
  go('小隊長沒手機，隊員擺', true, T0, 'u3', put(0, F({ p: 'p3' })));

  // ---- 開砲：打中再打 ----
  go = room(ready);
  go('還沒開始就開砲', false, T0, 'u1', shot(1, 0, 63, 0, 0));
  go('主持人開始', true, T0, 'h1', start());
  go('沒輪到就開砲', false, T0, 'u2', shot(1, 1, 63, 0, 0));
  go('冒充另一邊', false, T0, 'u2', shot(1, 0, 63, 0, 0, { p: 'p2' }));
  go('用別人的名字', false, T0, 'u2', shot(1, 0, 63, 0, 0));
  go('跳號', false, T0, 'u1', shot(2, 0, 63, 0, 0));
  for (const c of [64, -1, 1.5]) go('打在 ' + c, false, T0, 'u1', shot(1, 0, c, 0, 0));
  go('沒中卻記成打中', false, T0, 'u1', shot(1, 0, 63, 1, 0));
  go('打中卻沒記', false, T0, 'u1', shot(1, 0, 0, 0, 0));
  go('自己填時間', false, T0 + 9, 'u1', shot(1, 0, 63, 0, 0, { at: T0 }));
  go('不限時卻說對方超時', false, T0, 'u2', shot(1, 1, 63, 0, 0, { w: 1 }));
  go('沒記格子', false, T0, 'u1', { [B + 'shot/1']: shot(1, 0, 63, 0, 0)[B + 'shot/1'] });
  go('只記格子沒開砲', false, T0, 'u1', { [B + 'dot/0_63']: 1 });
  go('很久才開砲，打中', true, T0 + 9e6, 'u1', shot(1, 0, 0, 1, 0));
  go('打中後換對方打', false, T0 + 9e6, 'u2', shot(2, 1, 0, 1, 1));
  go('打過的格子再打', false, T0 + 9e6, 'u1', shot(2, 0, 0, 2, 0));
  go('改舊的', false, T0 + 9e6, 'u1', shot(1, 0, 5, 1, 0));
  go('主持人改舊的', false, T0 + 9e6, 'h1', { [B + 'shot/1/c']: 5 });
  go('刪舊的', false, T0 + 9e6, 'u1', { [B + 'shot/1']: null });
  go('打中再打，沒中', true, T0 + 9e6, 'u1', shot(2, 0, 63, 1, 0));
  go('沒中還想打', false, T0 + 9e6, 'u1', shot(3, 0, 62, 1, 0));
  go('主持人打錯邊', false, T0 + 9e6, 'h1', shot(3, 0, 62, 1, 0));
  go('主持人代打，沒寫是誰', true, T0 + 9e6, 'h1', shot(3, 1, 63, 1, 0, { p: null }));
  go('換回來打', true, T0 + 9e6, 'u1', shot(4, 0, 62, 1, 0));
  go('主持人提早結束', true, T0 + 9e6, 'h1', { [B + 'end']: NOW });
  go('結束後開砲', false, T0 + 9e6, 'u2', shot(5, 1, 62, 1, 0));
  go('結束後主持人開砲', false, T0 + 9e6, 'h1', shot(5, 1, 62, 1, 0));
  go('玩家改設定', false, T0 + 9e6, 'u1', { [B + 'again']: false });
  go('主持人清掉這一局', true, T0 + 9e6, 'h1', { 'play/boom': null });

  go = room(ready);
  go('後手先開始', true, T0, 'h1', start(0));
  go('後手先打', true, T0, 'u2', shot(1, 1, 63, 0, 0));
  go = room(ready, {}, false);
  go('房間關了還開砲', false, T0, 'u1', shot(1, 0, 63, 0, 0));

  go = room(ready);
  go('主持人開始', true, T0, 'h1', start());
  SHIP_CELLS.forEach((c, i) => go('連續打中第 ' + (i + 1) + ' 格', true, T0, 'u1', shot(i + 1, 0, c, i + 1, 0)));
  go('全沉了還打', false, T0, 'u1', shot(13, 0, 63, 12, 0));
  go('全沉了對方還打', false, T0, 'u2', shot(13, 1, 63, 12, 0));

  // ---- 一人一發 ----
  go = room({ ...ready, again: false });
  go('主持人開始', true, T0, 'h1', start());
  go('打中', true, T0, 'u1', shot(1, 0, 0, 1, 0));
  go('打中也不能再打', false, T0, 'u1', shot(2, 0, 1, 2, 0));
  go('換對方', true, T0, 'u2', shot(2, 1, 0, 1, 1));

  // ---- 限時 15 秒，每次先留 3 秒放動畫：一段 18 秒 ----
  go = room({ ...ready, len: 15000, gap: 3000 });
  go('主持人開始', true, T0, 'h1', start());
  go('時間到之後太久', false, T0 + 18501, 'u1', shot(1, 0, 63, 0, 0));
  go('主持人代打也不能超時', false, T0 + 18501, 'h1', shot(1, 0, 63, 0, 0));
  go('對方提早打', false, T0 + 17999, 'u2', shot(1, 1, 63, 0, 0, { w: 1 }));
  go('時間到，不用誰寫就輪到對方', true, T0 + 21000, 'u2', shot(1, 1, 63, 0, 0, { w: 1 }));
  go('換回來，最後一刻', true, T0 + 39500, 'u1', shot(2, 0, 63, 0, 0));
  go('兩邊都超時，又輪到對方', true, T0 + 39500 + 37000, 'u2', shot(3, 1, 62, 0, 0, { w: 2 }));
  go('限時沒有留動畫時間', false, T0, 'h1', { [B + 'gap']: null, [B + 'len']: 15000 });

  // ---- 隊伍開砲 ----
  const tr = { ...ready, sides: team.sides };
  go = room(tr, teamRoom('p1'));
  go('主持人開始', true, T0, 'h1', start());
  go('隊員打', true, T0, 'u3', shot(1, 0, 0, 1, 0, { p: 'p3' }));
  go('別隊的人打', false, T0, 'u2', shot(2, 0, 1, 2, 0, { p: 'p2' }));
  go('沒分到隊的人打', false, T0, 'u5', shot(2, 0, 1, 2, 0, { p: 'p5' }));
  go = room({ ...tr, how: 'cap' }, teamRoom('p1'));
  go('主持人開始', true, T0, 'h1', start());
  go('只讓小隊長，隊員打', false, T0, 'u3', shot(1, 0, 63, 0, 0, { p: 'p3' }));
  go('小隊長打', true, T0, 'u1', shot(1, 0, 0, 1, 0));
  go('小隊長換隊', true, T0, 'h1', { 'players/p1/team': 't2', 'teams/t1/cap': null });
  go('沒有小隊長了，隊員接著打', true, T0, 'u3', shot(2, 0, 63, 1, 0, { p: 'p3' }));

  // ---- 記號 ----
  const note = (s, p, c) => ({ [`${B}note/${s}/${p}`]: c });
  go = room(tr, teamRoom());
  go('還沒開始就做記號', false, T0, 'u3', note(0, 'p3', 5));
  go('主持人開始', true, T0, 'h1', start());
  go('做記號', true, T0, 'u3', note(0, 'p3', 5));
  go('改記號', true, T0, 'u3', note(0, 'p3', 0));
  go('擦掉記號', true, T0, 'u3', note(0, 'p3', null));
  go('寫隊友的記號', false, T0, 'u3', note(0, 'p1', 5));
  go('在對方那邊做記號', false, T0, 'u3', note(1, 'p3', 5));
  go('沒分到隊的人做記號', false, T0, 'u5', note(0, 'p5', 5));
  for (const c of [64, -1, 1.5, '5']) go('記號在 ' + JSON.stringify(c), false, T0, 'u3', note(0, 'p3', c));

  // 四子棋：輪到的手機可以改整個遊戲；沒輪到的不行
  go = make({ b: '0', who: 'u1' }, 'c4');
  go('四子棋沒輪到', false, T0, 'u2', { 'play/c4/b': '1' });
  go('四子棋輪到', true, T0, 'u1', { 'play/c4/b': '1' });
  return result;
};
