// 登入、第一次建帳號、忘記密碼。
import { auth } from './db.js';
import { S } from './state.js';

export function authErrText(e) {
  const c = (e && e.code) || '';
  if (
    c === 'auth/invalid-credential' ||
    c === 'auth/wrong-password' ||
    c === 'auth/user-not-found' ||
    c === 'auth/invalid-login-credentials'
  )
    return '帳號或密碼不對';
  if (c === 'auth/invalid-email') return '電子郵件格式不對';
  if (c === 'auth/email-already-in-use') return '這個電子郵件已經建過帳號，直接登入';
  if (c === 'auth/too-many-requests') return '試太多次了，請稍後再試';
  if (c === 'auth/network-request-failed') return '連不上，請檢查網路';
  if (c === 'auth/weak-password') return '密碼至少 6 個字';
  return '失敗了，請再試一次';
}

export const signedIn = () => {
  const u = auth.currentUser;
  return u && !u.isAnonymous ? u : null;
};

// 送出中：按鈕先停用，回來一定要打開。直接改按鈕，不重畫，才不會把正在打的字和焦點弄掉（ISSUES.md FE-15）
export function setBusy(on) {
  S.showLogin = on ? 'busy' : '';
  const b = document.querySelector('#app form .btn.go');
  if (b) b.disabled = on;
}

// 密碼用完就丟，不留在記憶體裡
export function forgetPw() {
  delete S.drafts.pw;
  delete S.drafts.pw2;
}

// 登入／第一次建帳號／忘記密碼，三種用同一張表單
export function loginView() {
  const mode = S.drafts.authMode || 'in';
  const busyNow = S.showLogin === 'busy';
  const title = { in: '管理者登入', new: '建立管理者帳號', reset: '重設密碼' }[mode];
  let h =
    `<form data-form="${{ in: 'login', new: 'signup', reset: 'resetPw' }[mode]}"><h2>${title}</h2>` +
    `<label class="fld" style="margin-top:var(--space-md)"><span>電子郵件</span><input id="f-email" type="email" data-draft="email" autocomplete="username" inputmode="email"></label>`;
  if (mode !== 'reset')
    h += `<label class="fld"><span>密碼</span><input id="f-pw" type="password" data-draft="pw" autocomplete="${
      mode === 'new' ? 'new-password' : 'current-password'
    }"></label>`;
  if (mode === 'new')
    h +=
      '<label class="fld"><span>再輸入一次</span><input id="f-pw2" type="password" data-draft="pw2" autocomplete="new-password"></label><p class="soft small">密碼至少 6 個字。建好後還要開通成管理者才能用。</p>';
  if (mode === 'reset') h += '<p class="soft small">會寄一封重設密碼的信到這個信箱。</p>';
  h += `<div class="acts"><button class="btn go"${busyNow ? ' disabled' : ''}>${
    { in: '登入', new: '建立帳號', reset: '寄重設信' }[mode]
  }</button></div></form>`;
  h += `<div class="acts" style="margin-top:var(--space-md)">${
    mode === 'in'
      ? '<button class="btn sm" data-act="authMode" data-d="new">第一次用</button><button class="btn sm" data-act="authMode" data-d="reset">忘記密碼</button>'
      : '<button class="btn sm" data-act="authMode" data-d="in">回登入</button>'
  }</div>`;
  return h;
}
