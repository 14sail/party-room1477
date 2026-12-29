// 房間情境共用的開場：一間有四個人、兩隊的房間，一台主持人、一台電視、兩支玩家手機。
const ROOM = 'PARTY2';
const KEY = 'abcdefghij';
const INVITE = 'abcdefghijklmnop';

function seed(w, more = {}) {
  w.db.data = {
    admins: { boss: true },
    roomKeys: { [ROOM]: KEY },
    hostInvites: { [ROOM]: { [INVITE]: { t: w.time } } },
    library: {
      ox: { name: 'OOXX', kind: 'phys', modes: 'team', lines: '兩隊各拿三個圈或叉\n先連成一條線的隊伍獲勝！' },
      ball: {
        name: '球球你不要過來',
        kind: 'phys',
        modes: 'all,team',
        lines: '圍著圈圈坐在椅子上',
        sizes: '每隊 2–3 人',
      },
    },
    rooms: {
      [ROOM]: {
        info: { name: '跨年聚會', date: '2026-01-10', open: true, tv: true, gift: false },
        hosts: { host: { token: INVITE, t: w.time, play: false } },
        joined: { tv: KEY, ann: KEY, bob: KEY },
        players: {
          p1: { n: '小安', o: 1, team: 't0', by: 'ann', av: 'GreenNinja' },
          p2: { n: '阿寶', o: 2, team: 't1', by: 'bob', av: 'lin' },
          p3: { n: '凱西', o: 3, team: 't0' },
          p4: { n: 'David', o: 4, team: 't1' },
        },
        teams: { t0: { n: '紅隊', o: 0, cap: 'p1' }, t1: { n: '藍隊', o: 1 } },
        ...more,
      },
    },
  };
}

const LINK = 'room.html?r=' + ROOM + '&k=' + KEY;
const user = (uid) => ({ uid, isAnonymous: true });
const openHost = (w) => w.open('host', LINK, { user: user('host') });
const openPlayer = (w, name) => w.open(name, LINK, { user: user(name) });
async function openTv(w) {
  const tv = await w.open('tv', LINK, {
    width: 1280,
    height: 720,
    user: user('tv'),
    store: { ['room-tv-' + ROOM]: '1' },
  });
  await tv.tap('.tv-gate');
  return tv;
}

// 開一個遊戲：主持人、電視、兩支手機都進房，遊戲按了「開始」
// opt：solo 不分隊、plays 主持人也下場（用 p3 凱西）、noTv 沒接電視、caps 兩隊都有小隊長
async function startGame(w, id, extra, opt = {}) {
  seed(w, { lineup: { 0: 'a:' + id }, ...extra });
  const r = w.db.data.rooms[ROOM];
  if (opt.solo) {
    delete r.teams;
    Object.values(r.players).forEach((p) => delete p.team);
  }
  if (opt.caps) r.teams.t1.cap = 'p2';
  if (opt.noTv) r.info.tv = false;
  if (opt.plays) {
    r.hosts.host.play = true;
    Object.assign(r.players.p3, { by: 'host', av: 'EggBoy' });
  }
  const host = await openHost(w);
  const tv = opt.noTv ? null : await openTv(w);
  const ann = await openPlayer(w, 'ann');
  const bob = await openPlayer(w, 'bob');
  await host.tap('[data-tab=game]');
  await host.act('startGame', { id: 'a:' + id });
  // 下場玩的主持人：電視要放什麼在「更多」裡
  const plays = r.hosts.host.play;
  if (plays) await more(host, 'tv');
  await host.act('fcGo', { id: 'intro' });
  await w.tick(3000);
  await w.snap('說明');
  await host.act('fcGo', { id: 'game' });
  if (plays) await shut(host);
  const play = () => (w.db.data.rooms[ROOM].play || {})[id] || {};
  return { host, tv, ann, bob, play, room: () => w.db.data.rooms[ROOM] };
}

// 遊戲結束後進度要清掉（BE-09）；keep 是主持人自己設的東西，要留著
async function endGame(w, g, keep = []) {
  if (g.room().hosts.host.play) await g.host.act('sheet', { id: 'more' });
  await g.host.sure('endGame');
  const left = Object.keys(g.play()).filter((k) => !keep.includes(k));
  if (left.length) throw new Error('結束後還留著上一局的 ' + left.join('、'));
  await w.snap('結束');
}

// 下場玩的主持人：打開「更多」的一段，用完按叉叉
async function more(host, sec) {
  await host.act('sheet', { id: 'more' });
  await host.act('sheetSec', { id: sec });
}
const shut = (host) => host.tap('.sheet-x');

module.exports = { more, shut, ROOM, KEY, INVITE, LINK, seed, user, openHost, openPlayer, openTv, startGame, endGame };
