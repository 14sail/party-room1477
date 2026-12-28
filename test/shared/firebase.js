// Firebase 的入口。要換 SDK 版本只改這個檔；連哪個專案看 ../config.js。
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { firebaseConfig } from '../config.js';

export {
  ref,
  get,
  set,
  onValue,
  update,
  runTransaction,
  push,
  serverTimestamp,
  onDisconnect,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
export {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

// name 不同，登入狀態就分開存：房間的匿名登入不會蓋掉管理入口的電子郵件登入，反過來也是
export function connect(name) {
  const app = initializeApp(firebaseConfig, name);
  return { db: getDatabase(app), auth: getAuth(app) };
}
