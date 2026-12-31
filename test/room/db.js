// 連線與寫入。
import { push, ref, runTransaction, update, connect } from '../shared/firebase.js';
import { toast } from '../shared/util.js';
import { S } from './state.js';
import { info } from './data.js';

export const { db, auth } = connect('room');

// 一律走這裡：離線不寫、房間關了不寫、失敗要讓人看到（SPEC 第 3 節）
export async function save(job, okText, denied = '沒有權限') {
  if (!S.online) {
    toast('沒有網路，還沒存');
    return false;
  }
  if (S.room && info().open === false) {
    toast('房間已關閉');
    return false;
  }
  let late = false;
  const work = job();
  work.catch(() => {
    if (late) toast('剛才有一筆沒存成功');
  });
  try {
    await Promise.race([
      work,
      new Promise((done) =>
        setTimeout(() => {
          late = true;
          done();
        }, 4000),
      ),
    ]);
    if (late) toast('網路慢，連上後會補存');
    else if (okText) toast(okText);
    return true;
  } catch (e) {
    console.error('save error', e);
    toast(/permission/i.test(String(e && (e.code || e.message))) ? denied : '沒存成功，再試一次');
    return false;
  }
}

export const base = () => `rooms/${S.code}`;
export const write = (paths, okText, denied) => save(() => update(ref(db, base()), paths), okText, denied);

export const tx = (path, fn, okText) =>
  save(
    () =>
      runTransaction(ref(db, `${base()}/${path}`), (c) => fn(c || {})).then((r) => {
        if (!r.committed) throw new Error('aborted');
      }),
    okText,
  );
export const newId = (path) => push(ref(db, `${base()}/${path}`)).key;
