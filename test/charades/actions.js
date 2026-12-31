// 按鈕的動作。一律用交易寫入：兩支手機同時按也不會算兩次。
import { ref, runTransaction } from '../shared/firebase.js';
import { db } from './db.js';
import { $, store, toast } from '../shared/util.js';
import { S, clean, justEnded, lines, mins, phaseOf, sNow } from './state.js';
import { goBig } from './screen.js';
import { forgetUsed, own, peek, putBack, reshuffle, took } from './deck.js';
import { ctlJoin, home, leave, tvStart } from './pair.js';
import { render } from './views.js';

const buzz = (p) => {
  try {
    navigator.vibrate && navigator.vibrate(p);
  } catch (e) {}
};

let askTimer;
const KEEP = ['t', 'tv', 'c', 'len'];

const base = (x) => {
  const o = {};
  KEEP.forEach((k) => {
    if (x[k] !== undefined) o[k] = x[k];
  });
  return o;
};

async function run(fn, after, undone) {
  let done = false;
  try {
    const r = await runTransaction(ref(db, `charades/${S.code}`), (x) => {
      if (!x || !x.t) return;
      return fn(x);
    });
    done = r.committed;
    if (done && after) after();
  } catch (e) {
    console.error('tx', e);
    toast('沒存到，再按一次');
  }
  if (!done && undone) undone();
}

async function tx(fn, after) {
  if (S.busy) return;
  S.busy = true;
  await run(fn, after);
  S.busy = false;
}

const A = {
  asTv: async () => {
    await goBig();
    tvStart(false);
  },
  asCtl: () => {
    S.mode = 'join';
    S.joinErr = '';
    render();
    setTimeout(() => {
      const i = $('code');
      if (i && !i.value) i.focus();
    }, 50);
  },
  solo: () => ctlJoin('', true),
  home,
  min: (d) => {
    store.set('ch-min', d.v);
    render();
  },
  start: () => {
    const w = peek();
    const len = mins() * 60;
    return tx(
      (x) => ({ ...base(x), len, st: sNow(), n: 0, p: 0, cur: w, log: '' }),
      () => {
        took(w);
        buzz(20);
      },
    );
  },
  // 不等上一下存好：網路慢時連按也不會漏。題目先拿走，沒算到再放回去
  hit: (d) => {
    const ok = d.v === '1';
    const w = peek();
    const was = S.g;
    took(w);
    return run(
      (x) => {
        // 另一支手機同時按了：這一題已經算過
        if (phaseOf(x) !== 'run' || ['st', 'cur', 'n', 'p'].some((k) => x[k] !== was[k])) return;
        const y = { ...x, cur: w, n: (x.n || 0) + (ok ? 1 : 0), p: (x.p || 0) + (ok ? 0 : 1) };
        const add = `${(ok ? '1' : '0') + (x.cur || '')}\n`;
        if ((x.log || '').length + add.length <= 6000) y.log = (x.log || '') + add;
        return y;
      },
      () => buzz(ok ? 30 : [15, 40, 15]),
      () => putBack(w),
    );
  },
  undo: () => {
    let back = '';
    return tx(
      (x) => {
        if (phaseOf(x) !== 'run' || !x.log) return;
        const ls = lines(x);
        const last = ls.pop();
        back = x.cur || '';
        return {
          ...x,
          cur: last.w,
          n: Math.max(0, (x.n || 0) - (last.ok ? 1 : 0)),
          p: Math.max(0, (x.p || 0) - (last.ok ? 0 : 1)),
          log: ls.map((l) => `${(l.ok ? '1' : '0') + l.w}\n`).join(''),
        };
      },
      () => {
        if (back) putBack(back);
        toast('退回上一題');
      },
    );
  },
  end: () => {
    if (S.asking !== 'end') {
      S.asking = 'end';
      clearTimeout(askTimer);
      askTimer = setTimeout(() => {
        S.asking = '';
        render();
      }, 3000);
      render();
      return;
    }
    S.asking = '';
    return tx((x) => (x.st && !x.en ? { ...x, en: sNow() } : undefined));
  },
  again: () => tx((x) => (phaseOf(x) === 'end' && !justEnded(x) ? base(x) : undefined)),
  bank: () => {
    S.sub = 'bank';
    render();
  },
  bankBack: () => {
    S.sub = '';
    render();
  },
  saveBank: () => {
    const v = ($('own').value || '').trim().slice(0, 3000);
    const only = $('only').checked;
    store.set('ch-own', v || null);
    store.set('ch-only', only ? '1' : null);
    reshuffle();
    if (only && !own().length) toast('還沒有自己的題目，先用內建的');
    else toast('存好了');
    S.sub = '';
    render();
  },
  resetUsed: () => {
    forgetUsed();
    toast('出過的會再出');
    render();
  },
  newCode: () => {
    leave();
    tvStart(true);
  },
  retryTv: () => tvStart(false),
};

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const f = A[b.dataset.act];
  if (f) await f(b.dataset);
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'join') {
    const c = clean($('code').value);
    if (c.length !== 4) {
      S.joinErr = '代碼是 4 碼';
      render();
      return;
    }
    ctlJoin(c, false);
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'code') {
    const v = clean(e.target.value);
    if (v !== e.target.value) e.target.value = v;
  }
});
