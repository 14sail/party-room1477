import { connect, ref, runTransaction, update } from '../shared/firebase.js';
import { toast } from '../shared/util.js';
import { S } from './state.js';

export const { db, auth } = connect();

// 寫入一律走這裡：離線不寫、失敗要讓人看到（SPEC 第 3 節）
export async function write(paths, okText) {
  if (!S.online) {
    toast('沒有網路，還沒存');
    return false;
  }
  if (S.busy) {
    toast('還在存，等一下');
    return false;
  }
  S.busy = true;
  try {
    await update(ref(db), paths);
    if (okText) toast(okText);
    return true;
  } catch (e) {
    console.error('write error', e);
    toast('沒存成功，再試一次');
    return false;
  } finally {
    S.busy = false;
  }
}

// 逗號分隔的名單（藏起來的遊戲、勾選的角色）只加或拿掉一個：連續快點、兩位管理者同時改都不會互相蓋掉
export async function toggle(path, key, on) {
  if (!S.online) return toast('沒有網路，還沒存');
  try {
    await runTransaction(ref(db, path), (v) => {
      const list = new Set((v || '').split(',').filter(Boolean));
      if (on) list.add(key);
      else list.delete(key);
      return [...list].join(',') || null;
    });
    toast('已存');
  } catch (e) {
    console.error('write error', e);
    toast('沒存成功，再試一次');
  }
}
