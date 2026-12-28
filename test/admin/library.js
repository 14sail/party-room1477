// 遊戲庫：新增與修改實體遊戲，列出內建遊戲。
import { esc } from '../shared/util.js';
import { ICON } from '../shared/icons.js';
import { GAMES, MODES } from '../games/list.js';
import { S } from './state.js';
import { askBtn } from './render.js';

export const SAMPLES = [
  {
    name: 'OOXX',
    kind: 'phys',
    modes: 'team',
    lines: '兩隊各拿三個圈或叉\n擊掌之後，換下一個人出動\n放上去，或移動自己隊的\n先連成一條線的隊伍獲勝！',
  },
  {
    name: '球球你不要過來',
    kind: 'phys',
    modes: 'all',
    lines: '每隊派出 2 到 3 人\n圍著圈圈坐在椅子上\n把球踢進別人的椅子底下！\n被進洞的人要扣分',
    sizes: '每隊 2–3 人',
  },
];

const SHORT = { ...MODES, solo: '個人' };

const modeText = (s) =>
  String(s || '')
    .split(',')
    .map((k) => MODES[k])
    .filter(Boolean)
    .join('・');

export function libView() {
  const list = Object.entries(S.lib)
    .filter(([, g]) => g.kind === 'phys')
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'zh-Hant'));
  let h = `<section><div class="head"><h2>實體遊戲</h2>${
    S.editing ? '' : `<button class="btn go sm" data-act="editGame" data-id="new">${ICON.plus}新增</button>`
  }</div>`;
  if (S.editing) h += gameForm();
  if (!list.length && !S.editing)
    h +=
      '<p class="soft">還沒有遊戲。</p><div class="acts"><button class="btn" data-act="samples">加入上次的遊戲</button></div>';
  h += `<ul>${list
    .filter(([id]) => id !== S.editing)
    .map(
      ([id, g]) =>
        `<li class="item"><span class="who"><b>${esc(g.name)}</b><span class="soft small">${esc(
          [modeText(g.modes), g.sizes].filter(Boolean).join('・') || '沒有說明',
        )}</span></span><button class="btn sm" data-act="editGame" data-id="${esc(id)}">改</button></li>`,
    )
    .join('')}</ul></section>`;
  const fixed = (title, list) =>
    `<section><div class="head"><h2>${title}</h2><span class="soft small">內建</span></div><ul>${list
      .map(
        (g) =>
          `<li class="item"><span class="who"><b>${g.name}</b><span class="soft small">${g.note || `${g.modes.map((m) => SHORT[m]).join('／')}・畫面：${g.aid}`}</span></span></li>`,
      )
      .join('')}</ul></section>`;
  h +=
    fixed(
      '實體遊戲・附畫面',
      GAMES.filter((g) => g.aid),
    ) +
    fixed(
      '手機遊戲',
      GAMES.filter((g) => g.phone),
    );
  return h;
}

function gameForm() {
  const g = S.editing === 'new' ? {} : S.lib[S.editing] || {};
  const modes = (S.drafts.gmodes !== undefined ? S.drafts.gmodes : g.modes || 'all').split(',');
  return (
    `<form class="card" data-form="saveGame" style="margin-bottom:var(--space-md)">` +
    `<label class="fld"><span>名稱</span><input id="f-gname" data-draft="gname" maxlength="20" autocomplete="off"></label>` +
    `<label class="fld"><span>說明 <span class="soft small">一行一句，可空著</span></span><textarea id="f-glines" data-draft="glines" maxlength="500"></textarea></label>` +
    `<label class="fld"><span>人數 <span class="soft small">可空著</span></span><input id="f-gsizes" data-draft="gsizes" maxlength="20" placeholder="例如：每隊 2–3 人" autocomplete="off"></label>` +
    `<fieldset class="fld" style="border:0;padding:0;margin:var(--space-md) 0 0"><span style="display:block;font-weight:700;margin-bottom:var(--space-xs)">對陣方式</span><div class="checks">${Object.entries(
      MODES,
    )
      .map(
        ([k, t]) =>
          `<label class="check"><input type="checkbox" data-mode="${k}"${modes.includes(k) ? ' checked' : ''}>${
            t
          }</label>`,
      )
      .join('')}</div></fieldset>` +
    `<div class="acts"><button class="btn go">存</button><button type="button" class="btn" data-act="cancelGame">取消</button>${
      S.editing !== 'new' ? askBtn('dropGame', '刪除', '確定刪除') : ''
    }</div></form>`
  );
}
