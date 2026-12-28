#!/usr/bin/env node
// 回歸檢查：每次推測試站、搬正式站之前跑一次。
//   node tools/regress.cjs
// 每一項對應 ISSUES.md 的編號；這裡抓得到的是「會用字面看出來」的問題，
// 抓不到的（要實機、要看畫面的）列在 ISSUES.md 的「手動回歸」。
// 失敗（✗）要修好才能推；注意（!）要看過、確定是故意的。
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const has = f => fs.existsSync(path.join(ROOT, f));
let fail = 0, warn = 0;
const bad = (id, msg) => { fail++; console.log('✗ [' + id + '] ' + msg); };
const note = (id, msg) => { warn++; console.log('! [' + id + '] ' + msg); };
const ok = msg => console.log('✓ ' + msg);

const PAGES = fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.html'));
const ALL = [...PAGES.filter(has), ...PAGES.map(f => 'test/' + f)];
const KEYS = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
const scripts = s => [...s.matchAll(/<script( type="module")?>([\s\S]*?)<\/script>/g)].map(m => ({mod: !!m[1], code: m[2]}));
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');

// ---- OPS-09 語法 ----
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regress-')); let n = 0;
  for(const f of ALL) scripts(rd(f)).forEach((b, i) => {
    const out = path.join(dir, path.basename(f) + '_' + i + (b.mod ? '.mjs' : '.js')); fs.writeFileSync(out, b.code); n++;
    try{ cp.execFileSync(process.execPath, ['--check', out], {stdio: 'pipe'}); }
    catch(e){ bad('OPS-09', f + ' 第 ' + (i + 1) + ' 個 <script> 語法錯誤：' + String(e.stderr).split('\n').slice(0, 4).join(' ')); }
  });
  ok('語法檢查 ' + n + ' 個 <script>');
}

// ---- OPS-01 正式站不能帶測試設定；正式站與測試站除了設定以外要一樣 ----
{
  const norm = s => s.replace(/\r/g, '').split('\n').filter(l => !l.includes('這是測試專案'))
    .map(l => { for(const k of KEYS) l = l.replace(new RegExp('(' + k + ': ")[^"]+(")'), '$1*$2'); return l; }).join('\n');
  for(const f of PAGES.filter(has)){
    const p = rd(f), t = rd('test/' + f);
    if(p.includes('party-room1477-test')) bad('OPS-01', f + '（正式站）裡出現 party-room1477-test');
    if(!p.includes('"party-room1477"')) bad('OPS-01', f + '（正式站）沒有指向正式專案 party-room1477');
    if(!t.includes('party-room1477-test')) bad('OPS-01', 'test/' + f + ' 沒有指向測試專案');
    if(norm(p) !== norm(t)) note('OPS-01', f + ' 跟測試站除了設定以外還有差異（測試站有還沒搬的改動，或正式站被單獨改過）');
  }
  const noProd = PAGES.filter(f => !has(f)); if(noProd.length) note('OPS-01', '只有測試站有、正式站沒有：' + noProd.join('、'));
  ok('正式站設定檢查');
}

// ---- OPS-07 備份（含密碼明碼）不能進 git ----
{
  let tracked = ''; try{ tracked = cp.execSync('git ls-files backups', {cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore']}).toString().trim(); }catch(e){}
  if(tracked) bad('OPS-07', 'backups/ 有檔案被 git 追蹤：' + tracked.split('\n').slice(0, 3).join('、'));
  ok('備份未進 git');
}

// ---- 規則檔 ----
{
  try{
    const r = JSON.parse(rd('firebase-rules.json')).rules;
    for(const k of ['admins', 'roomKeys', 'hostInvites', 'library', 'rooms', 'charades'])
      if(!(k in r)) bad('BE-15', 'firebase-rules.json 少了頂層 ' + k);
    const s = JSON.stringify(r);
    if(/members|claims|people-list/.test(s)) bad('BE-15', 'firebase-rules.json 還有原專案的成員判斷（members／claims），新專案沒有這些資料');
    ok('規則檔可解析，頂層齊全');
  }catch(e){ bad('BE-15', 'firebase-rules.json 不是合法 JSON：' + e.message); }
}

// ---- 逐頁的字面檢查 ----
// game.html 是 12/17 紀念版、不再改，只做上面的語法與設定檢查
for(const f of ALL.filter(f => !/(^|\/)game\.html$/.test(f))){
  const s = rd(f), code = stripComments(scripts(s).map(b => b.code).join('\n')), html = stripComments(s);
  // UI-10 不用 emoji
  const emo = html.match(/\p{Extended_Pictographic}/gu);
  if(emo) bad('UI-10', f + ' 有 emoji：' + [...new Set(emo)].join(' '));
  // FE-01 fit() 回傳字串，拿來加要先轉數字
  const fitAdd = code.match(/[^+]\s*\bfit\([^)]*\)\s*\+\s*\d/g);
  if(fitAdd) bad('FE-01', f + ' fit() 的結果直接 + 數字（會變字串相接）：' + fitAdd.join(' '));
  // UI-09 不存在的 class
  if(/class="banner warn"/.test(s)) bad('UI-09', f + ' 用了不存在的 .banner.warn');
  // UI-06 iOS 輸入框小於 16px 會自動放大
  const tinyInput = [...s.matchAll(/(input|select|textarea)[^{}]*\{[^}]*font-size:\s*(1[0-5]|[0-9])px/g)].map(m => m[0].slice(0, 60));
  if(tinyInput.length) bad('UI-06', f + ' 輸入框字小於 16px：' + tinyInput.join(' | '));
  // UI-08 手機用 100vh 會被網址列吃掉
  // min-height:100vh 沒關係；拿 100vh 定高度（height、max-height、calc）才會被網址列吃掉
  const vh = (s.match(/(^|[^-])(height|max-height|--[\w-]+):[^;{}]*100vh/gm) || []).length;
  if(vh && !/100dvh/.test(s)) note('UI-08', f + ' 有 ' + vh + ' 處用 100vh 定高度，沒有 100dvh 的版本');
  // UI-05 focus 外框不能拿掉
  const ol = (s.match(/outline:\s*none/g) || []).length;
  if(ol > (/room\.html$/.test(f) ? 1 : 0)) note('UI-05', f + ' 有 ' + ol + ' 處 outline:none，確認有替代的焦點樣式');
  // AV-02 語音解鎖不能念空字（iOS 會略過、不算解鎖）
  if(/new SpeechSynthesisUtterance\(\s*(''|"")\s*\)/.test(code)) bad('AV-02', f + ' 用空字解鎖語音，iOS 無效');
  // AV-04 iOS 上 cancel 後馬上 speak 會被吞掉
  if(/speechSynthesis\.cancel\(\);\s*speechSynthesis\.speak/.test(code)) bad('AV-04', f + ' cancel() 後馬上 speak()');
  // AV-03 音效被語音打斷後要接回，不能看到沒在跑就放棄
  if(/function play\([^)]*\)\{\s*if\([^\n]*ctx\.state !== 'running'\)\s*return/.test(code))
    (/speechSynthesis/.test(code) ? bad : note)('AV-03', f + ' 音效在通道被打斷時直接放棄（有語音的頁一定要先 resume 再播；沒語音的頁遇到來電、通知也可能被打斷）');
  if(/speechSynthesis/.test(code) && /AudioContext/.test(code) && !/\.resume\(/.test(code)) bad('AV-03', f + ' 同時用語音與音效，但沒有接回音效通道的程式');
}

// ---- FE-10／FE-12 我畫我猜：抽題與判答（從頁面抽出真正的程式來跑） ----
for(const f of ['test/room.html', 'room.html'].filter(has)){
  const s = rd(f), cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if(i < 0 || j < 0) throw new Error('找不到 ' + a); return s.slice(i, j); };
  try{
    const code = cut('    const GROUPS = [', '    const GAPS') + cut('    const norm = t =>', '    // 這一題現在輪到誰') + cut('    function dgPick(){', '    APP_ACT.dgGap');
    const shuffle = a => { a = a.slice(); for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    let cur = [];
    const m = new Function('shuffle', 'seq', code + '; return {BANK, GRP, dgPick, right, COUNT};')(shuffle, () => cur);
    const all = m.BANK.flat(), dup = all.filter((w, i) => all.indexOf(w) !== i);
    if(dup.length) bad('FE-10', f + ' 題庫有重複的名字或別名：' + [...new Set(dup)].join('、'));
    let broke = 0;
    for(let r = 0; r < 2000; r++){
      const p = m.dgPick(), sim = p.filter(i => m.GRP[i] >= 0).length;
      if(p.length !== m.COUNT || new Set(p).size !== m.COUNT || sim < 8 || sim > 12) broke++;
      for(let k = 1; k < p.length; k++) if(m.GRP[p[k]] >= 0 && m.GRP[p[k]] === m.GRP[p[k - 1]]){ broke++; break; }
    }
    if(broke) bad('FE-12', f + ' 抽題 2000 局有 ' + broke + ' 局不合規定（16 個、不重複、相似 8–12 個、同組不相鄰）');
    const id = w => m.BANK.findIndex(b => b[0] === w);
    const T = [['籃球','球',0],['籃球','一顆籃球',1],['公車','車',0],['汽車','公車',0],['電視','電視遙控器',0],['遙控器','電視遙控器',1],['魚','鯨魚',0],['電腦','平板電腦',0],['荷包蛋','蛋糕',0],['手機','電話',1],['鼓','打鼓',1],['貓','貓咪',1]];
    const wrong = T.filter(([q, a, want]) => { cur = [id(q)]; return m.right({}, {ty: 'w', k: 0}, a) !== !!want; });
    if(wrong.length) bad('FE-10', f + ' 判答不符：' + wrong.map(([q, a, w]) => q + '←' + a + (w ? ' 應該算' : ' 不該算')).join('、'));
    ok(f + ' 我畫我猜抽題與判答 ' + T.length + ' 例');
  }catch(e){ bad('FE-10', f + ' 抽不出我畫我猜的程式來測（結構改了就要一起改這段檢查）：' + e.message); }
}

console.log('\n' + (fail ? '✗ ' + fail + ' 項失敗' : '✓ 沒有失敗') + (warn ? '，' + warn + ' 項要看過' : '') + '。手動回歸見 ISSUES.md。');
process.exit(fail ? 1 : 0);
