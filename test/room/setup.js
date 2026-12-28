// 設定分頁與邀請卡。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { avOf, shape } from './look.js';
import { qrSvg } from '../shared/qr.js';
import { S } from './state.js';
import { info, members, playerUrl, players, teams } from './data.js';
import { askBtn } from './render.js';

// 玩家入口：頂端「邀請」打開；還沒有玩家進來時，計分榜最上面也直接放
export function inviteCard(closable) {
  const u = playerUrl();
  const head = `<div class="head"><h2>玩家入口</h2>${
    closable ? '<button class="btn sm" data-act="invite">收起</button>' : ''
  }</div>`;
  if (!u)
    return `<section class="card invite-card" style="margin-bottom:var(--space-lg)">${
      head
    }<p class="soft small">還讀不到入場碼，等一下再看。</p></section>`;
  return (
    `<section class="card invite-card" style="margin-bottom:var(--space-lg)">${head}${qrSvg(
      u,
      '入場 QR code',
    )}<p class="small soft url">${esc(u)}</p>` +
    `<div class="acts"><button class="btn sm" data-act="copy">複製連結</button>${
      navigator.share ? '<button class="btn sm" data-act="share">分享</button>' : ''
    }</div></section>`
  );
}

export function setupView() {
  const i = info();
  const list = players();
  const host = (S.room.hosts || {})[S.uid] || {};
  let h =
    `<section><div class="head"><h2>這場</h2></div>` +
    `<label class="check"><input type="checkbox" data-act-change="tv"${
      i.tv ? ' checked' : ''
    }>有電視（觀賽畫面）</label>` +
    `<label class="check"><input type="checkbox" data-act-change="play"${
      host.play ? ' checked' : ''
    }>我也下場玩</label>`;
  h += `<div style="margin-top:var(--space-md)">${inviteCard(false)}</div>`;
  h += '</section>';

  h +=
    `<section><div class="head"><h2>名單</h2><span class="soft small">${list.length} 人</span></div>` +
    `<form class="inline" data-form="addPlayer" style="margin-top:0"><input id="f-add" data-draft="add" maxlength="200" placeholder="名字" autocomplete="off" aria-label="名字"><button class="btn go">加</button></form>` +
    `<p class="soft small" style="margin-top:var(--space-xs)">一次加很多人：用空白或逗號隔開。</p>` +
    `<ul style="margin-top:var(--space-md)">${list
      .map((p) => {
        if (S.drafts.renaming === p.id)
          return `<li class="item"><form class="inline" data-form="rename" data-id="${esc(
            p.id,
          )}" style="flex:1;margin:0"><input id="f-rename" data-draft="rename" maxlength="10" aria-label="新名字"><button class="btn go">存</button><button type="button" class="btn" data-act="renameCancel">取消</button></form></li>`;
        const tag = p.by ? (p.by === S.uid ? '<span class="tag">我</span>' : '<span class="tag on">已選</span>') : '';
        return `<li class="item"><span class="who"><b class="name" style="font-size:inherit">${avOf(p.id)}${esc(
          p.n,
        )}</b></span>${tag}${
          p.by && p.by !== S.uid ? askBtn('release', '放開', '確定放開', p.id, 'sm') : ''
        }<button class="btn sm" data-act="renameStart" data-id="${esc(p.id)}">改</button>${askBtn(
          'dropPlayer',
          '刪',
          '確定刪',
          p.id,
          'sm',
        )}</li>`;
      })
      .join('')}</ul></section>`;

  const ts = teams();
  h += `<section><div class="head"><h2>隊伍</h2></div><div class="seg">${[0, 2, 3, 4]
    .map(
      (n) =>
        `<button class="btn sm" data-act="teamCount" data-d="${n}" aria-pressed="${
          ts.length === n || (n === 0 && ts.length < 2)
        }">${n ? `${n} 隊` : '不分隊'}</button>`,
    )
    .join('')}</div>`;
  if (ts.length >= 2) {
    h += `<div class="acts"><button class="btn go" data-act="drawTeams" ${list.length ? '' : 'disabled'}>${
      ICON.shuffle
    }隨機分隊</button></div>`;
    h += ts
      .map(
        (t) =>
          `<div class="card tc${
            t.o
          }" style="margin-top:var(--space-md);border-left:6px solid var(--tc)"><form class="inline" data-form="teamName" data-id="${
            t.id
          }" style="margin-top:0">${shape(t.o).replace(
            'class="shape"',
            'class="shape" style="width:28px;height:28px;align-self:center"',
          )}<input data-draft="tn${t.id}" maxlength="10" aria-label="隊名"><button class="btn sm">存</button></form>` +
          `<label class="fld" style="margin-top:var(--space-sm)"><span class="small">小隊長 <span class="soft">可不指定</span></span><select data-act-change="cap" data-id="${
            t.id
          }"><option value="">不指定</option>${members(t.id)
            .map((p) => `<option value="${esc(p.id)}"${t.cap === p.id ? ' selected' : ''}>${esc(p.n)}</option>`)
            .join('')}</select></label>` +
          `<p class="small soft" style="margin-top:var(--space-sm)">${
            members(t.id)
              .map((p) => esc(p.n))
              .join('、') || '還沒有人'
          }</p></div>`,
      )
      .join('');
    h += `<p class="sub">一個一個分</p><ul>${list
      .map(
        (p) =>
          `<li class="item" style="flex-wrap:wrap"><span class="who" style="min-width:5em"><b>${esc(
            p.n,
          )}</b></span><span class="seg" style="flex:2;min-width:200px">${ts
            .map(
              (t) =>
                `<button class="btn sm tc${t.o}" data-act="setTeam" data-id="${esc(p.id)}" data-key="${
                  t.id
                }" aria-pressed="${p.team === t.id}" aria-label="${esc(t.n)}">${shape(t.o)}</button>`,
            )
            .join('')}</span></li>`,
      )
      .join('')}</ul>`;
  }
  h += '</section>';
  return h;
}
