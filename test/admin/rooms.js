// 房間列表與單一房間：玩家入口、主持人、活動、角色、看得到的遊戲、關閉與重置。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { CHARS, charImg, charsOn } from '../shared/chars.js';
import { INVITE_DAYS, S } from './state.js';
import { qrSvg } from '../shared/qr.js';
import { askBtn } from './render.js';
import { GAMES } from '../games/list.js';

const pad2 = (n) => String(n).padStart(2, '0');

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const when = (t) => {
  if (!t) return '';
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

export const ROOM_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const KEY_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const roomUrl = (r, q) => `${new URL('room.html', location.href).href.split('#')[0].split('?')[0]}?r=${r}${q}`;
const playerLink = (r) => (S.keys[r] ? roomUrl(r, `&k=${S.keys[r]}`) : '');
const hostLink = (r, tok) => roomUrl(r, `&h=${tok}`);

const roomCounts = (r) => ({
  players: Object.keys(r.players || {}).length,
  hosts: Object.keys(r.hosts || {}).length,
  joined: Object.keys(r.joined || {}).length,
});

export function roomsView() {
  const list = Object.entries(S.rooms).sort(
    (a, b) => ((b[1].info || {}).date || '').localeCompare((a[1].info || {}).date || '') || a[0].localeCompare(b[0]),
  );
  let h = `<section><div class="head"><h2>房間</h2>${
    S.showNew ? '' : `<button class="btn go sm" data-act="newRoom">${ICON.plus}開新房間</button>`
  }</div>`;
  if (S.showNew)
    h +=
      '<form class="card" data-form="newRoom" style="margin-bottom:var(--space-md)"><label class="fld"><span>名稱</span><input id="f-rname" data-draft="rname" maxlength="30" placeholder="例如：尾牙" autocomplete="off"></label>' +
      '<div class="acts"><button class="btn go">開房間</button><button type="button" class="btn" data-act="cancelNew">取消</button></div></form>';
  if (!list.length && !S.showNew) h += '<p class="soft">還沒有房間。</p>';
  h += list
    .map(([code, r]) => {
      const info = r.info || {};
      const c = roomCounts(r);
      return (
        `<button class="room${info.open ? '' : ' off'}" data-act="pick" data-id="${code}"><span class="who"><b>${esc(
          info.name || '未命名',
        )}</b><span class="soft small">${c.players} 人・主持 ${c.hosts}</span></span>` +
        `<span class="tag${info.open ? ' on' : ''}">${info.open ? '進行中' : '已關閉'}</span>${ICON.right}</button>`
      );
    })
    .join('');
  return `${h}</section>`;
}

function qrBlock(url, label, actCopy) {
  return `<div class="qr">${qrSvg(url, 'QR code')}<div><p class="url">${esc(
    url,
  )}</p><div class="acts"><button class="btn sm" data-act="copy" data-url="${esc(url)}">${ICON.copy}${
    label || '複製連結'
  }</button>${
    navigator.share ? `<button class="btn sm" data-act="share" data-url="${esc(url)}">${ICON.share}分享</button>` : ''
  }</div></div></div>`;
}

export function roomView(code) {
  const r = S.rooms[code];
  const info = r.info || {};
  const c = roomCounts(r);
  const now = Date.now();
  const inv = Object.entries(S.invites[code] || {})
    .filter(([, v]) => v.t > now - INVITE_DAYS * 864e5)
    .sort((a, b) => b[1].t - a[1].t);
  const hosts = Object.entries(r.hosts || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
  const nameBy = (uid) => {
    const p = Object.values(r.players || {}).find((p) => p.by === uid);
    return p ? p.n : '';
  };
  let h = `<button class="link back" data-act="pick" data-id="">${ICON.left}房間列表</button>`;
  h += `<div class="head"><h2 style="font-size:var(--text-xl)">${esc(info.name || '未命名')}</h2><span class="tag${
    info.open ? ' on' : ''
  }">${info.open ? '進行中' : '已關閉'}</span></div>`;
  h += `<p class="soft small">` + `房號 <span class="code">${code}</span>・${c.players} 人・${c.joined} 台已進房</p>`;

  h += '<section style="margin-top:var(--space-lg)"><div class="head"><h2>玩家入口</h2></div>';
  if (!info.open) h += '<p class="soft">房間關閉中，進不來。</p>';
  else if (playerLink(code))
    h += `<div class="card">${qrBlock(playerLink(code))}</div><div class="acts">${askBtn(
      'rekey',
      '換一組入場碼',
      '確定換？舊 QR 會失效',
    )}</div>`;
  else
    h +=
      '<p class="soft">讀不到入場碼。</p><div class="acts"><button class="btn" data-act="newKey">補一組入場碼</button></div>';
  h += '</section>';

  h += `<section><div class="head"><h2>主持人</h2>${
    info.open && !inv.length ? `<button class="btn sm" data-act="invite">${ICON.plus}發主持人連結</button>` : ''
  }</div>`;
  h += `<p class="soft small" style="margin-bottom:var(--space-sm)">同一個連結大家共用，${
    INVITE_DAYS
  } 天內有效。要踢人：先作廢連結，再收回。</p>`;
  h += inv
    .map(
      ([tok, v]) =>
        `<div class="card"><p class="small" style="margin-bottom:var(--space-sm)"><b>主持人連結</b><span class="soft">・${when(
          v.t,
        )} 發出</span></p>${qrBlock(hostLink(code, tok))}<div class="acts">${askBtn(
          'dropInvite',
          '作廢',
          '確定作廢',
          tok,
        )}</div></div>`,
    )
    .join('');
  h += hosts.length
    ? `<ul style="margin-top:var(--space-md)">${hosts
        .map(
          ([uid, v], i) =>
            `<li class="item"><span class="who"><b>主持人 ${i + 1}${
              nameBy(uid) ? `・${esc(nameBy(uid))}` : ''
            }</b><span class="soft small">${when(v.t)} 加入${v.play ? '・也下場玩' : ''}</span></span>${askBtn(
              'revoke',
              '收回',
              '確定收回',
              uid,
            )}</li>`,
        )
        .join('')}</ul>`
    : inv.length
      ? ''
      : '<p class="soft">還沒有主持人。</p>';
  h += '</section>';

  // 這間房的主持人在遊戲庫看得到哪些（存的是「藏起來的」，新加的遊戲預設看得到）
  const hide = new Set(
    String(info.hide || '')
      .split(',')
      .filter(Boolean),
  );
  const phys = Object.entries(S.lib)
    .filter(([, g]) => g.kind === 'phys')
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'zh-Hant'));
  const all = GAMES.map((g) => `a:${g.id}`).concat(phys.map(([id]) => `l:${id}`));
  const opt = (k, n) =>
    `<label class="check"><input type="checkbox" data-see="${esc(k)}"${hide.has(k) ? '' : ' checked'}>${esc(
      n,
    )}</label>`;
  // 交換禮物由管理者決定這間房有沒有（主持人不能改）
  h += `<section><div class="head"><h2>活動</h2></div><label class="check"><input type="checkbox" data-gift${
    info.gift ? ' checked' : ''
  }>交換禮物</label></section>`;
  // 這間房的玩家選形象時看得到哪些真人角色（存的是「勾選的」，預設都沒有）
  const chars = charsOn(info.chars);
  h += `<section><div class="head"><h2>角色</h2><span class="soft small">${
    CHARS.filter(([k]) => chars.has(k)).length
  } / ${CHARS.length}</span></div><div class="card casts">${CHARS.map(
    ([k, n, file]) =>
      `<label class="check"><input type="checkbox" data-char="${k}"${chars.has(k) ? ' checked' : ''}>${charImg(
        file,
        'cast',
      )}${n}</label>`,
  ).join('')}</div></section>`;
  h +=
    `<section><div class="head"><h2>看得到的遊戲</h2><span class="soft small">${
      all.filter((k) => !hide.has(k)).length
    } / ${all.length}</span></div><div class="card">` +
    `<p class="sub">手機遊戲</p>${GAMES.filter((g) => g.phone)
      .map((g) => opt(`a:${g.id}`, g.name))
      .join('')}<p class="sub">實體遊戲・附畫面</p>${GAMES.filter((g) => g.aid)
      .map((g) => opt(`a:${g.id}`, g.name))
      .join('')}<p class="sub">實體遊戲</p>${
      phys.length ? phys.map(([id, g]) => opt(`l:${id}`, g.name)).join('') : '<p class="soft small">遊戲庫是空的。</p>'
    }</div></section>`;

  h +=
    `<section><div class="head"><h2>房間</h2></div><form class="card" data-form="renameRoom"><label class="fld"><span>名稱</span><input id="f-ename" data-draft="ename" maxlength="30" autocomplete="off"></label><div class="acts"><button class="btn">存</button></div></form>` +
    `<div class="acts">${
      info.open
        ? askBtn('closeRoom', '關閉房間', '確定關閉？大家只能看')
        : '<button class="btn" data-act="openRoom">重新開放</button>'
    }${askBtn('resetRoom', '重置房間', '確定重置？分數歸零')}${askBtn(
      'dropRoom',
      '刪除房間',
      '確定刪除？分數也會不見',
    )}</div><p class="soft small" style="margin-top:var(--space-xs)">重置：分數、遊戲進度、投影、交換禮物清空；名單、隊伍、這場的遊戲、主持人不變。</p></section>`;
  return h;
}

export function startEditRoom(code) {
  const i = (S.rooms[code] || {}).info || {};
  S.drafts.ename = i.name || '';
}
