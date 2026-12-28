// 按鈕（act）、要按兩下的按鈕（sure）、欄位改變（change）、表單（form）要做的事。
import { ref, set } from '../shared/firebase.js';
import { db, newId, save, write } from './db.js';
import { $, copyText, rand, shuffle, store, toast } from '../shared/util.js';
import { S, params } from './state.js';
import { TEAM_NAMES, num, signed } from './look.js';
import { lastBatch, picked, whoText } from './scoring.js';
import {
  cur,
  fc,
  gifts,
  info,
  members,
  myPid,
  nameOf,
  player,
  playerUrl,
  players,
  role,
  sNow,
  teamOf,
  teams,
} from './data.js';

import { clearPlay, curApp, curItem, curTo, itemOf, lineup } from './catalog.js';
import { enter } from './enter.js';
import { render } from './render.js';
import { renderFocus } from './focus.js';
import { tvGate } from './tv.js';

export const act = {
  reload() {
    location.reload();
  },
  hostYes() {
    S.hostYes = true;
    S.phase = 'boot';
    enter();
  },
  hostNo() {
    S.phase = 'hostno';
    params.delete('h');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : ''));
  },
  async setAv(d) {
    const me = myPid();
    if (!me) return;
    await write({ [`players/${me}/av`]: d.id });
  },
  avDone() {
    S.avOpen = false;
    S.avSkip = true;
  },
  avOpen() {
    S.avOpen = true;
    scrollTo(0, 0);
  },
  nameOpen() {
    S.nameOpen = true;
    scrollTo(0, 0);
  },
  nameClose() {
    S.nameOpen = false;
  },
  libToggle(d, b) {
    S.libOpen = b.getAttribute('aria-expanded') !== 'true';
  },
  async iam(d) {
    const mine = myPid();
    const w = { [`players/${d.id}/by`]: S.uid };
    if (mine && mine !== d.id) {
      w[`players/${mine}/by`] = null;
      w[`players/${mine}/av`] = null;
    }
    const ok = await write(w);
    if (ok) {
      S.tab = role() === 'host' ? 'me' : 'score';
      S.nameOpen = false;
      if (mine !== d.id) S.avSkip = false;
      scrollTo(0, 0);
    }
  },
  async notMe() {
    const mine = myPid();
    if (mine) await write({ [`players/${mine}/by`]: null, [`players/${mine}/av`]: null });
    S.avSkip = false;
  }, // 形象跟著人走，放開名字就清掉
  beTv() {
    store.set(`room-tv-${S.code}`, '1');
    tvGate();
    render();
    renderFocus();
  },
  row(d) {
    S.openRow = S.openRow === d.id ? '' : d.id;
    delete S.drafts.pad;
  },
  async score(d) {
    await addScore([`${d.key}:${d.id}`], Number(d.d));
    return false;
  },
  multi(d, b) {
    S.multi = b.getAttribute('aria-expanded') !== 'true';
  },
  pick(d) {
    S.picked = S.picked.includes(d.id) ? S.picked.filter((k) => k !== d.id) : S.picked.concat(d.id);
  },
  pickAll(d) {
    const all = curTo() === 't' ? teams().map((t) => `t:${t.id}`) : players().map((p) => `p:${p.id}`);
    S.picked = S.picked.filter((k) => k[0] !== curTo()).concat(d.d === '1' ? all : []);
  },
  async scoreMany(d) {
    await addMany(Number(d.d));
  },
  async scoreTo(d) {
    if (cur()) await write({ [`show/set/${cur().g}/to`]: d.d });
    else S.scoreTo = d.d;
  },
  async setBy(d) {
    if (cur()) await write({ [`show/set/${cur().g}/by`]: d.d });
  },
  barScore() {
    S.barOpen = !S.barOpen;
  },
  setToggle(d, b) {
    S.setOpen = b.getAttribute('aria-expanded') !== 'true';
  },
  padSign(d) {
    S.padNeg = d.d === '-1' ? `${d.key}:${d.id}` : '';
  },
  copy() {
    copyText(playerUrl());
    return false;
  },
  share() {
    navigator.share({ title: info().name || '遊戲房間', url: playerUrl() }).catch(() => {});
    return false;
  },
  invite() {
    S.inviteOpen = false;
    render();
    return false;
  },
  async fcGo(d) {
    const f = fc();
    const x = d.id === 'text' ? (S.drafts.board !== undefined ? S.drafts.board : (f && f.x) || '') : '';
    const pull = info().tv
      ? !!(f && f.pull) || d.id === 'intro' || (d.id === 'game' && !!(curApp() && curApp().phone))
      : true;
    if (d.id === 'text' && S.drafts.board === undefined) S.drafts.board = x;
    await write({ focus: { p: d.id, t: Date.now(), x, pull } });
  },
  watch() {
    S.preview = true;
    renderFocus();
    return false;
  },
  async setTheme(d) {
    await write({ 'info/theme': d.id || null });
  },
  async fcEnd() {
    S.preview = false;
    await write({ focus: null });
  },
  newGame(d) {
    S.newGame = d.d === '1';
    if (S.newGame) {
      S.drafts.ngName = '';
      S.drafts.ngLines = '';
      S.drafts.ngModes = 'all';
      setTimeout(() => {
        const el = $('f-ng');
        if (el) el.focus();
      });
    }
  },
  async addGame(d) {
    const l = lineup();
    if (l.includes(d.id)) return;
    if (S.libOpen === null) S.libOpen = true; // 正在挑遊戲，加了第一個也不要突然收起來
    await write({ lineup: Object.fromEntries(l.concat(d.id).map((k, i) => [i, k])) });
  },
  async moveGame(d) {
    const l = lineup();
    const i = Number(d.id);
    const j = i + Number(d.d);
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    await write({ lineup: Object.fromEntries(l.map((k, n) => [n, k])) });
  },
  async dropGame(d) {
    const l = lineup();
    l.splice(Number(d.id), 1);
    await write({ lineup: l.length ? Object.fromEntries(l.map((k, n) => [n, k])) : null });
  },
  async startGame(d) {
    const it = itemOf(d.id);
    if (!it) return;
    S.openRow = '';
    S.picked = [];
    S.pickedFor = '';
    S.setOpen = null;
    // 開始只是換成這個遊戲；說明要主持人自己按「播放說明」。電視正在放上一個遊戲的說明或畫面就先退回計分榜
    const f = fc();
    const w = { 'show/cur': { g: d.id, t: Date.now() } };
    // 換成另一個遊戲：那個遊戲上一次留下的進度一起清掉（同一個遊戲正在進行就不動）
    if (it.app && !(cur() && cur().g === d.id)) Object.assign(w, clearPlay(it.app));
    if (f && (f.p === 'intro' || f.p === 'game')) w.focus = { p: 'board', t: Date.now(), x: '', pull: !!f.pull };
    await write(w);
  },
  async setMode(d) {
    if (cur()) await write({ [`show/set/${cur().g}/mode`]: d.id });
  },
  async teamCount(d) {
    if (midGame()) return;
    const n = Number(d.d);
    const w = {};
    const now = teams();
    for (let i = 0; i < 4; i++) {
      const id = `t${i}`;
      const has = now.find((t) => t.id === id);
      if (i < n && !has) w[`teams/${id}`] = { n: TEAM_NAMES[i], o: i };
      if (i >= n && has) w[`teams/${id}`] = null;
    }
    players().forEach((p) => {
      if (p.team && Number(p.team.slice(1)) >= n) w[`players/${p.id}/team`] = null;
    });
    if (Object.keys(w).length) await write(w);
  },
  async setTeam(d) {
    const p = player(d.id);
    const w = { [`players/${d.id}/team`]: p && p.team === d.key ? null : d.key };
    teams().forEach((t) => {
      if (t.cap === d.id) w[`teams/${t.id}/cap`] = null; // 換隊就不是原本那隊的小隊長了
    });
    await write(w);
  },
  async drawTeams() {
    if (midGame()) return;
    const ts = teams();
    const list = shuffle(players().map((p) => p.id));
    const start = Math.floor(Math.random() * ts.length);
    const to = list.map((_, i) => ts[(start + i) % ts.length].id);
    const w = {};
    list.forEach((id, i) => {
      w[`players/${id}/team`] = to[i];
    });
    ts.forEach((t) => {
      w[`teams/${t.id}/cap`] = null;
      w[`teams/${t.id}/ord`] = null;
    });
    w['show/draw'] = { t: sNow(), order: list.join(','), to: to.join(',') };
    w.focus = { p: 'draw', t: Date.now(), x: '', pull: true };
    await write(w, '分好了');
  },
  renameStart(d) {
    S.drafts.renaming = d.id;
    S.drafts.rename = nameOf(d.id);
    setTimeout(() => {
      const el = $('f-rename');
      if (el) {
        el.focus();
        el.select();
      }
    });
  },
  renameCancel() {
    delete S.drafts.renaming;
  },
  async giftOpen(d) {
    if (d.d === '1')
      await write({
        'show/gift/open': true,
        'show/gift/order': shuffle(Object.keys(gifts())).join(','),
        focus: { p: 'gift', t: Date.now(), x: '', pull: true },
      });
    else await write({ 'show/gift/open': null });
  },
  async giftName(d) {
    await write({ [`show/gift/names/${d.id}`]: d.d === '1' ? true : null });
  },
  async capOrd(d) {
    const me = myPid();
    const tid = teamOf(me);
    const list = members(tid).map((p) => p.id);
    const i = list.indexOf(d.id);
    const j = i + Number(d.d);
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await write({ [`teams/${tid}/ord`]: list.join(',') });
  },
};

export const sure = {
  async quitPlay() {
    const w = { [`hosts/${S.uid}/play`]: false };
    const me = myPid();
    if (me) {
      w[`players/${me}/by`] = null;
      w[`players/${me}/av`] = null;
    }
    if (await write(w)) S.tab = 'setup';
  },
  async undo() {
    const l = lastBatch();
    if (l.length) await write(Object.fromEntries(l.map((x) => [`log/${x.id}`, null])), '已復原');
  },
  async release(d) {
    await write({ [`players/${d.id}/by`]: null, [`players/${d.id}/av`]: null }, '已放開');
  },
  async dropPlayer(d) {
    const w = { [`players/${d.id}`]: null, [`gifts/${d.id}`]: null };
    teams().forEach((t) => {
      if (t.cap === d.id) w[`teams/${t.id}/cap`] = null;
    });
    await write(w, '已刪除');
  },
  // 結束：這個遊戲的進度（題目、搶答、棋盤、結果）一起清掉，下次開是全新的；分數不動
  async endGame() {
    const it = curItem();
    S.barOpen = false;
    S.picked = [];
    S.pickedFor = '';
    await write({
      ...(it && it.app ? clearPlay(it.app) : {}),
      'show/cur': null,
      focus:
        fc() && (fc().p === 'intro' || fc().p === 'game')
          ? { p: 'board', t: Date.now(), x: '', pull: !!fc().pull }
          : fc(),
    });
  },
  async giftClear(d) {
    await write({ [`gifts/${d.id}`]: null }, '已清掉');
  },
};

export const change = {
  async pull(el) {
    const f = fc();
    if (f) await write({ 'focus/pull': el.checked });
  },
  async tv(el) {
    await write({ 'info/tv': el.checked });
  },
  async play(el) {
    const w = { [`hosts/${S.uid}/play`]: el.checked };
    const me = myPid();
    if (!el.checked && me) {
      w[`players/${me}/by`] = null;
      w[`players/${me}/av`] = null;
    }
    if ((await write(w)) && el.checked) {
      S.tab = 'me';
      S.nameOpen = false;
      S.avSkip = false;
      scrollTo(0, 0);
    }
  },
  async cap(el) {
    await write({ [`teams/${el.dataset.id}/cap`]: el.value || null });
  },
};

export const form = {
  async score(f) {
    const n = points(S.drafts.pad);
    if (!n) return false;
    const neg = S.padNeg === `${f.dataset.key}:${f.dataset.id}`;
    delete S.drafts.pad;
    S.padNeg = '';
    await addScore([`${f.dataset.key}:${f.dataset.id}`], neg ? -Math.abs(n) : Math.abs(n));
  },
  async scoreMany() {
    const n = points(S.drafts.many);
    if (!n) return false;
    if (await addMany(n)) delete S.drafts.many;
  },
  async addPlayer() {
    const names = (S.drafts.add || '')
      .split(/[\s,，、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length) {
      toast('先寫名字');
      return false;
    }
    const have = new Set(players().map((p) => p.n));
    const w = {};
    let o = Math.max(0, ...players().map((p) => p.o)) + 1;
    let bad = '';
    names.forEach((n) => {
      if (n.length > 10) bad = n;
      else if (!have.has(n)) {
        have.add(n);
        w[`players/${newId('players')}`] = { n, o: o++ };
      }
    });
    if (bad) {
      toast('名字最多 10 個字');
      return false;
    }
    if (!Object.keys(w).length) {
      toast('名字重複了');
      return false;
    }
    if (await write(w, `加了 ${Object.keys(w).length} 人`)) {
      S.drafts.add = '';
      setTimeout(() => {
        const el = $('f-add');
        if (el) el.focus();
      });
    }
  },
  async rename(f) {
    const n = (S.drafts.rename || '').trim();
    if (!n || n.length > 10) {
      toast('名字 1 到 10 個字');
      return false;
    }
    if (players().some((p) => p.n === n && p.id !== f.dataset.id)) {
      toast('名字重複了');
      return false;
    }
    if (await write({ [`players/${f.dataset.id}/n`]: n }, '已改')) delete S.drafts.renaming;
  },
  async teamName(f) {
    const n = (S.drafts[`tn${f.dataset.id}`] || '').trim();
    if (!n || n.length > 10) {
      toast('隊名 1 到 10 個字');
      return false;
    }
    await write({ [`teams/${f.dataset.id}/n`]: n }, '已存');
  },
  async gift() {
    const t = (S.drafts.gift || '').trim();
    const me = myPid();
    if (!t) {
      toast('先寫一句話');
      return false;
    }
    if (t.length > 60) {
      toast('最多 60 個字');
      return false;
    }
    if (await write({ [`gifts/${me}`]: t }, '送出了')) delete S.drafts.gift;
  },
  async newGame(f) {
    const name = (S.drafts.ngName || '').trim();
    const modes = [...f.querySelectorAll('[data-ngmode]')]
      .filter((x) => x.checked)
      .map((x) => x.dataset.ngmode)
      .join(',');
    if (!name) {
      toast('先取名字');
      return false;
    }
    if (!modes) {
      toast('至少選一種對陣方式');
      return false;
    }
    const g = { name, kind: 'phys', modes, room: S.code };
    const lines = (S.drafts.ngLines || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n');
    if (lines) g.lines = lines;
    const id = `g${Date.now().toString(36)}${rand(4, 'abcdefghijkmnpqrstuvwxyz23456789')}`;
    const ok = await save(() => set(ref(db, `library/${id}`), g));
    if (!ok) return false;
    S.lib[id] = g;
    S.newGame = false;
    await act.addGame({ id: `l:${id}` });
  },
};

// 玩到一半改隊數或重新分隊，玩法會跟著變、這一局的成績會對不上
function midGame() {
  const app = curApp();
  if (!app || app.idle()) return false;
  toast('先玩完這一局再分隊');
  return true;
}

// 自訂分數：全形、逗號、各種負號都收；不對就提示並回 0
function points(v) {
  const n = num(
    String(v || '')
      .normalize('NFKC')
      .replace(/[\s,，、_]/g, '')
      .replace(/^[−–—]/, '-'),
  );
  if (Number.isInteger(n) && n !== 0 && Math.abs(n) <= 9999) return n;
  toast('打 1 到 9999');
  return 0;
}

// 一次加給好幾個（p:玩家、t:隊伍）：一起寫、時間相同，復原時也一起退
function addScore(keys, d) {
  const app = curApp();
  const r = app && app.result ? app.result() : null;
  const g = cur() ? cur().g : '';
  const at = Date.now();
  const w = r ? { [`show/set/${g}/paid`]: r.key } : {};
  keys.forEach((k) => {
    w[`log/${newId('log')}`] = { to: k.slice(2), k: k[0], d, at, ...(g ? { g: g.slice(0, 40) } : {}) };
  });
  return write(w);
}

async function addMany(d) {
  const keys = picked();
  if (!keys.length) {
    toast('先選要加給誰');
    return false;
  }
  const ok = await addScore(keys, d);
  if (ok) {
    toast(`${whoText(keys.map((k) => ({ k: k[0], to: k.slice(2) })))} ${signed(d)}`);
    S.picked = [];
    S.barOpen = false;
  } else S.picked = keys;
  return ok;
}

// 按了開始：接電視時電視一律切到遊戲畫面（不管原本在計分榜、QR 或說明）；沒電視時把說明或計分榜換成遊戲，不然會蓋住玩家手機
export const introToGame = () => {
  const f = fc();
  if (info().tv) return f && f.p === 'game' ? null : act.fcGo({ id: 'game' });
  return f && (f.p === 'intro' || f.p === 'board') ? write({ focus: { ...f, p: 'game', t: Date.now() } }) : null;
};
