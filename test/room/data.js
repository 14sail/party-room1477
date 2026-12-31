// 從房間資料算出來的：玩家、隊伍、分數、身分、伺服器時間。都是現算，不另外存。
import { store } from '../shared/util.js';
import { ENTRY_KEY, S } from './state.js';

export const sNow = () => Date.now() + S.offset;
export const info = () => (S.room && S.room.info) || {};
export const isHost = () => !!(S.room && S.room.hosts && S.room.hosts[S.uid]);
const isTv = () => !isHost() && store.get(`room-tv-${S.code}`) === '1';
export const role = () => (!S.room ? '' : isHost() ? 'host' : isTv() ? 'tv' : 'player');

export const players = () =>
  Object.entries((S.room && S.room.players) || {})
    .map(([id, p]) => ({ id, n: p.n, o: p.o || 0, team: p.team || '', by: p.by || '', av: p.av || '' }))
    .sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1));
export const player = (id) => players().find((p) => p.id === id);
export const nameOf = (id) => (player(id) || {}).n || '';
export const myPid = () => (players().find((p) => p.by === S.uid) || {}).id || '';

export const teams = () =>
  Object.entries((S.room && S.room.teams) || {})
    .map(([id, t]) => ({ id, n: t.n, o: t.o || 0, cap: t.cap || '', ord: t.ord || '' }))
    .sort((a, b) => a.o - b.o);
export const team = (id) => teams().find((t) => t.id === id);

export const teamOf = (pid) => {
  const p = player(pid);
  return p && team(p.team) ? p.team : '';
};

export const hasTeams = () => teams().length >= 2;

// 隊裡的出場順序：小隊長排過就照排的，其他人接在後面
export function members(tid) {
  const list = players().filter((p) => p.team === tid);
  const t = team(tid);
  const ord = t && t.ord ? t.ord.split(',') : [];
  return list.slice().sort((a, b) => {
    const x = ord.indexOf(a.id);
    const y = ord.indexOf(b.id);
    return (x < 0 ? 999 : x) - (y < 0 ? 999 : y) || a.o - b.o;
  });
}

export const logs = () =>
  Object.entries((S.room && S.room.log) || {})
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([id, l]) => ({ id, ...l }));

function scores() {
  const ps = {};
  const ts = {};
  players().forEach((p) => {
    ps[p.id] = 0;
  });
  teams().forEach((t) => {
    ts[t.id] = 0;
  });
  logs().forEach((l) => {
    if (l.k === 't') {
      if (ts[l.to] !== undefined) ts[l.to] += l.d;
      // m 是加分當時的隊員，之後換隊也跟著人走；舊資料沒有 m，照現在的隊員（隊伍還在才算）
      const then = l.m === undefined ? null : l.m.split(',');
      players().forEach((p) => {
        if (then ? then.includes(p.id) : p.team === l.to && ts[l.to] !== undefined) ps[p.id] += l.d;
      });
    }
    if (l.k === 'p' && ps[l.to] !== undefined) {
      ps[l.to] += l.d;
      const t = teamOf(l.to);
      if (t) ts[t] += l.d;
    }
  });
  return { ps, ts };
}

// 個人加分算進他的隊；整隊加分算一次給隊，每個隊員也都看得到
export function ranked() {
  const { ps } = scores();
  const list = players().map((p) => ({ ...p, s: ps[p.id] }));
  list.forEach((p) => {
    p.rank = 1 + list.filter((q) => q.s > p.s).length;
  });
  return list.sort((a, b) => a.rank - b.rank || a.o - b.o);
}

export function rankedTeams() {
  const { ts } = scores();
  const list = teams().map((t) => ({ ...t, s: ts[t.id] }));
  const top = Math.max(...list.map((t) => t.s));
  list.forEach((t) => {
    t.lead = list.length > 1 && t.s === top && list.some((x) => x.s !== top);
  });
  return list;
}

export const gifts = () => (S.room && S.room.gifts) || {};
export const giftShow = () => ((S.room && S.room.show) || {}).gift || {};
export const cur = () => ((S.room && S.room.show) || {}).cur || null;
export const fc = () => (S.room && S.room.focus && S.room.focus.p ? S.room.focus : null);
export const plays = () => (S.room && S.room.play) || {};

// 用最新的入場碼；讀不到就用自己進來時網址上那組
export const playerUrl = () =>
  S.entryKey || ENTRY_KEY ? `${location.origin + location.pathname}?r=${S.code}&k=${S.entryKey || ENTRY_KEY}` : '';
export const hostPlays = () => !!(((S.room && S.room.hosts) || {})[S.uid] || {}).play;
// 只有單純主持的人可以先看答案；自己也下場玩就不行
export const canPeek = () => isHost() && !hostPlays();
export const teamName = (tid) => (team(tid) || {}).n || '';
