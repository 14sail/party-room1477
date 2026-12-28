// 加分跳出來，以及換第一名時看一眼計分榜。
import { $focus, $pop } from './page.js';
import { esc, fit } from '../shared/util.js';
import { signed } from './look.js';
import { Sfx } from './sound.js';
import { whoText } from './scoring.js';
import { S } from './state.js';
import { hasTeams, logs, ranked, rankedTeams, role, team } from './data.js';
import { renderFocus } from './focus.js';

let seenLogs = null;
let popTimer;
let lastLead = '';
let peekTimers = [];

// 現在的第一名（有分隊看隊伍，沒分隊看個人）；同分就當沒有第一名
function leaderKey() {
  const l = hasTeams()
    ? rankedTeams().map((t) => ({ id: `t:${t.id}`, s: t.s }))
    : ranked().map((p) => ({ id: `p:${p.id}`, s: p.s }));
  if (l.length < 2) return '';
  const top = Math.max(...l.map((x) => x.s));
  const w = l.filter((x) => x.s === top);
  return w.length === 1 ? w[0].id : '';
}

function peekBoard() {
  peekTimers.forEach(clearTimeout);
  peekTimers = [
    setTimeout(() => {
      S.peek = true;
      renderFocus();
    }, 1800),
    setTimeout(() => {
      S.peek = false;
      renderFocus();
    }, 6300),
  ]; // 先讓加分貼紙跳完，再看 4.5 秒計分榜
}

export function trackLogs() {
  const ids = logs().map((l) => l.id);
  const lead = leaderKey();
  const was = lastLead;
  lastLead = lead;
  if (seenLogs === null) {
    seenLogs = new Set(ids);
    return;
  }
  const fresh = logs().filter((l) => !seenLogs.has(l.id));
  ids.forEach((id) => seenLogs.add(id));
  if (!fresh.length) return;
  const l = fresh[fresh.length - 1];
  const t = l.k === 't' ? team(l.to) : null;
  const batch = fresh.filter((x) => x.at === l.at);
  const one = batch.length === 1;
  const name = whoText(batch);
  if (!name) return;
  // 電視、被拉著看的手機、或停在計分榜上的人才跳；主持人自己按的不擋住他的手
  const show =
    role() === 'tv' ||
    (role() === 'player' && (S.tab === 'score' || !$focus.hidden)) ||
    (role() === 'host' && S.preview);
  Sfx.play(l.d < 0 ? 'fail' : l.d >= 100 ? 'cheer' : 'ding');
  if (!show) return;
  if (lead && lead !== was && !$focus.hidden) peekBoard();
  const d = signed(l.d);
  $pop.innerHTML = `<div class="pop${
    l.d < 0 ? ' minus' : t && one ? ` team tc${t.o}` : ''
  }"><div class="pop-name" style="--len:${fit(name)}">${esc(
    name,
  )}</div><div class="pop-d" style="--dlen:${d.length}">${d.replace('−', '-')}</div></div>`;
  clearTimeout(popTimer);
  popTimer = setTimeout(() => {
    $pop.innerHTML = '';
  }, 2200);
}
