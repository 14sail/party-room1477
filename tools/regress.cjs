#!/usr/bin/env node
// 回歸檢查：每次推測試站、搬正式站之前跑一次。
//   node tools/regress.cjs
// 每一項對應 ISSUES.md 的編號；這裡抓得到的是「會用字面看出來」的問題，
// 抓不到的（要實機、要看畫面的）列在 ISSUES.md 的「手動回歸」。
// 失敗（✗）要修好才能推；注意（!）要看過、確定是故意的。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const has = f => fs.existsSync(path.join(ROOT, f));
let fail = 0, warn = 0;
const bad = (id, msg) => { fail++; console.log('✗ [' + id + '] ' + msg); };
const note = (id, msg) => { warn++; console.log('! [' + id + '] ' + msg); };
const ok = msg => console.log('✓ ' + msg);

// 一個站＝根目錄（正式）或 test/（測試）：頁面加上這幾個資料夾裡的程式與樣式
const DIRS = ['shared', 'room', 'games', 'admin', 'charades'];
const walk = d => !has(d) ? [] : fs.readdirSync(path.join(ROOT, d), {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : /\.(js|css)$/.test(e.name) ? [d + '/' + e.name] : []);
const PAGES = fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.html'));
const site = base => [...PAGES.map(f => base + f), base + 'config.js', ...DIRS.flatMap(d => walk(base + d))].filter(has);
const ALL = [...site(''), ...site('test/')];
const KEYS = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
const scripts = s => [...s.matchAll(/<script( type="module")?>([\s\S]*?)<\/script>/g)].map(m => ({mod: !!m[1], code: m[2]}));
const codeOf = f => f.endsWith('.js') ? [{mod: true, code: rd(f)}] : f.endsWith('.html') ? scripts(rd(f)) : [];
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');

// ---- OPS-09 語法 ----
{
  let n = 0;
  for(const f of ALL) codeOf(f).forEach((b, i) => {
    n++;
    const r = cp.spawnSync(process.execPath, ['--input-type=' + (b.mod ? 'module' : 'commonjs'), '--check', '-'], {input: b.code, encoding: 'utf8'});
    if(r.status !== 0) bad('OPS-09', f + (f.endsWith('.html') ? ' 第 ' + (i + 1) + ' 個 <script>' : '') + ' 語法錯誤：' + String(r.stderr).split('\n').slice(0, 4).join(' '));
  });
  ok('語法檢查 ' + n + ' 段程式');
}

// ---- OPS-11 引用的檔案與名稱都要在。大小寫也要一樣：Windows 不分，GitHub Pages 分 ----
{
  const files = new Set(ALL);
  const at = (f, to) => path.posix.normalize(path.posix.dirname(f) + '/' + to);
  for(const f of ALL.filter(f => !f.endsWith('.css'))){
    const s = stripComments(rd(f));
    const refs = f.endsWith('.html') ? [...s.matchAll(/<(?:script[^>]* src|link rel="stylesheet" href)="(?!https?:)([^"]+)"/g)].map(m => ['', m[1]])
      : [...s.matchAll(/^(?:import\s*|(?:import|export)\s+([^;'"=]*?)\s*from\s*)['"](\.[^'"]+)['"]/gm)].map(m => [m[1] || '', m[2]]);
    for(const [names, to] of refs){
      const t = at(f, to);
      if(!files.has(t)){ bad('OPS-11', f + ' 引用的 ' + to + ' 不存在（大小寫也要一樣）'); continue; }
      const out = stripComments(rd(t));
      if(/^[\w$]/.test(names) && !/^export default /m.test(out)) bad('OPS-11', f + ' 引用 ' + to + '，但它沒有 export default');
      for(const n of ((names.match(/\{([^}]*)\}/) || [])[1] || '').split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean))
        if(!new RegExp('^export (?:async )?(?:function|const|let|class) ' + n.replace(/\$/g, '\\$') + '(?![\\w$])', 'm').test(out) && ![...out.matchAll(/^export (?:const )?\{([^}]*)\}/gm)].some(m => m[1].split(',').map(x => x.trim()).includes(n)))
          bad('OPS-11', f + ' 要的 ' + n + '，' + t + ' 沒有匯出');
    }
  }
  ok('檔案引用檢查');
}

// ---- OPS-01 正式站不能帶測試設定；正式站與測試站除了 config.js 以外要一樣 ----
{
  const lf = f => rd(f).replace(/\r/g, '');
  // 還沒拆檔的頁面，設定寫在頁面裡
  const norm = s => s.split('\n').filter(l => !l.includes('這是測試專案'))
    .map(l => { for(const k of KEYS) l = l.replace(new RegExp('(' + k + ': ")[^"]+(")'), '$1*$2'); return l; }).join('\n');
  const inline = f => /apiKey: "/.test(rd(f));
  for(const f of site('')){
    if(rd(f).includes('party-room1477-test')) bad('OPS-01', f + '（正式站）裡出現 party-room1477-test');
    if((f === 'config.js' || inline(f)) && !/"party-room1477"/.test(rd(f))) bad('OPS-01', f + '（正式站）沒有指向正式專案 party-room1477');
    if(f.endsWith('.html') && !inline(f) && /<script type="module" src/.test(rd(f)) && !has('config.js')) bad('OPS-01', f + '（正式站）已經拆檔，但根目錄沒有 config.js');
  }
  for(const f of site('test/')) if((f === 'test/config.js' || inline(f)) && !rd(f).includes('party-room1477-test')) bad('OPS-01', f + ' 沒有指向測試專案');
  // 只有一格寫錯（例如只有 databaseURL）也要抓到，寫在哪個檔都一樣
  for(const f of site('test/')) if(/party-room1477(-default-rtdb|\.firebase|")/.test(rd(f))) bad('OPS-01', f + '（測試站）裡出現正式專案的設定');
  const pages = new Set([...site(''), ...site('test/').map(f => f.slice(5))]); pages.delete('config.js');
  const differ = [...pages].filter(f => !has(f) || !has('test/' + f) || norm(lf(f)) !== norm(lf('test/' + f)));
  if(differ.length) note('OPS-01', differ.length + ' 個檔正式站跟測試站不一樣（還沒搬的改動，或正式站被單獨改過）：' + differ.slice(0, 5).join('、') + (differ.length > 5 ? '…' : ''));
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
    for(const k of ['admins', 'roomKeys', 'hostInvites', 'hostClaims', 'library', 'rooms', 'charades'])
      if(!(k in r)) bad('BE-15', 'firebase-rules.json 少了頂層 ' + k);
    const s = JSON.stringify(r);
    if(/members|claims|people-list/.test(s)) bad('BE-15', 'firebase-rules.json 還有原專案的成員判斷（members／claims），新專案沒有這些資料');
    ok('規則檔可解析，頂層齊全');
    for(const [file, name] of [['rules-pick', '選碗與搶答規則'], ['rules-boom', '轟隆隆規則'], ['rules-room', '房間規則']]){
      const m = require('./pages/' + file + '.cjs'), p = (m.check || m)(r);
      for(const w of p.wrong) bad('BE-15', name + '：' + w);
      ok(name + ' ' + p.count + ' 例');
    }
  }catch(e){ bad('BE-15', 'firebase-rules.json 不是合法 JSON，或規則算不出來：' + e.message); }
}

// ---- 逐頁的字面檢查 ----
// game.html 是 12/17 紀念版、不再改，只做上面的語法與設定檢查
// qrcode-lib.js 是別人的壓縮檔，也略過
for(const f of ALL.filter(f => !/(^|\/)(game\.html|qrcode-lib\.js)$/.test(f))){
  const s = rd(f), code = stripComments(codeOf(f).map(b => b.code).join('\n')), html = stripComments(s);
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
  if(ol > (/room(\.html|\/focus\.css)$/.test(f) ? 1 : 0)) note('UI-05', f + ' 有 ' + ol + ' 處 outline:none，確認有替代的焦點樣式');
  // AV-02 語音解鎖不能念空字（iOS 會略過、不算解鎖）
  if(/new SpeechSynthesisUtterance\(\s*(''|"")\s*\)/.test(code)) bad('AV-02', f + ' 用空字解鎖語音，iOS 無效');
  // AV-04 iOS 上 cancel 後馬上 speak 會被吞掉
  if(/speechSynthesis\.cancel\(\);\s*speechSynthesis\.speak/.test(code)) bad('AV-04', f + ' cancel() 後馬上 speak()');
  // AV-03 音效被語音打斷後要接回，不能看到沒在跑就放棄
  if(/function play\([^)]*\)\s*\{\s*if\s*\([^\n]*ctx\.state !== 'running'\)\s*return/.test(code))
    (/speechSynthesis/.test(code) ? bad : note)('AV-03', f + ' 音效在通道被打斷時直接放棄（有語音的頁一定要先 resume 再播；沒語音的頁遇到來電、通知也可能被打斷）');
  if(/speechSynthesis/.test(code) && /AudioContext/.test(code) && !/\.resume\(/.test(code)) bad('AV-03', f + ' 同時用語音與音效，但沒有接回音效通道的程式');
}

// ---- FE-16 每個遊戲資料夾都要登記齊全，而且互不引用 ----
{
  const plain = f => stripComments(rd(f));
  const ids = fs.readdirSync(path.join(ROOT, 'test/games'), {withFileTypes: true}).filter(e => e.isDirectory()).map(e => e.name);
  const list = plain('test/games/list.js'), index = plain('test/games/index.js'), page = plain('test/room.html');
  const inGames = ((list.match(/GAMES = \[([^\]]*)\]/) || [])[1] || '').split(',').map(x => x.trim());
  for(const g of ids){
    const name = (list.match(new RegExp("import (\\w+) from '\\./" + g + "/info\\.js'")) || [])[1];
    if(!name || !inGames.includes(name)) bad('FE-16', 'games/list.js 的 GAMES 沒有 ' + g);
    if(!index.includes("'./" + g + "/game.js'")) bad('FE-16', 'games/index.js 沒有 ' + g + ' 的 game.js');
    if(has('test/games/' + g + '/style.css') && !page.includes('href="games/' + g + '/style.css"')) bad('FE-16', 'room.html 沒有載入 games/' + g + '/style.css');
    if(!has('test/games/' + g + '/game.js')){ bad('FE-16', 'games/' + g + ' 沒有 game.js'); continue; }
    const code = plain('test/games/' + g + '/game.js');
    if(!new RegExp('APPS\\.' + g + ' = ').test(code)) bad('FE-16', 'games/' + g + '/game.js 沒有登記 APPS.' + g);
    // FE-21 每個遊戲都要能只按「下一步」走完、開始後鎖設定、幫主持人選好贏家，而且每種身分都測過
    for(const k of ['next', 'idle', 'result']) if(!new RegExp('^  ' + k + '\\(', 'm').test(code)) bad('FE-21', 'games/' + g + '/game.js 沒有 ' + k + '()');
    if(!has('tools/pages/scenarios/game-' + g + '-modes.cjs')) bad('FE-21', '沒有 game-' + g + '-modes.cjs，主持、下場、分隊、小隊長、沒電視都要測');
    // go 打錯字，電視就不會切到遊戲畫面（FE-09）
    for(const [, act] of ((code.match(/^  go: \[([^\]]*)\]/m) || [])[1] || '').matchAll(/'(\w+)'/g))
      if(!new RegExp('APP_ACT\\.' + act + ' = |^  (async )?' + act + '(:|\\()', 'm').test(code)) bad('FE-16', 'games/' + g + '/game.js 的 go 寫了 ' + act + '，但沒有這個按鈕');
    for(const f of walk('test/games/' + g).filter(f => f.endsWith('.js')))
      for(const m of plain(f).matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g))
        if(!/^\.\/|^\.\.\/\.\.\/(shared\/|room\/api\.js$)/.test(m[1])) bad('FE-16', f + ' 引用了 ' + m[1] + '，遊戲只能用自己資料夾、shared/ 和 room/api.js');
  }
  ok('遊戲登記 ' + ids.length + ' 個');
}

// ---- FE-25 主持人按「?」看的步驟：每個遊戲都要有，3 到 4 行、每行 12 個字內 ----
async function checkHelp(f){
  const { help } = (await import(require('url').pathToFileURL(path.join(ROOT, f)))).default;
  if(!Array.isArray(help) || help.length < 3 || help.length > 4) return bad('FE-25', f + ' 的 help 要有 3 到 4 行（主持人按「?」看的步驟）');
  for(const l of help) if([...l].length > 12) bad('FE-25', f + ' 的 help「' + l + '」超過 12 個字');
}
// ---- FE-10／FE-12 我畫我猜：抽題與判答（直接執行真正的程式） ----
async function checkDg(f){
  globalThis.location ??= {pathname: '/'}; globalThis.document ??= {addEventListener(){}};   // shared/util.js 載入時會用到
  const m = await import(require('url').pathToFileURL(path.join(ROOT, f)));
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
  const T = [['籃球','球',0],['籃球','一顆籃球',1],['公車','車',0],['汽車','公車',0],['電視','電視遙控器',0],['遙控器','電視遙控器',1],['魚','鯨魚',0],['電腦','平板電腦',0],['荷包蛋','蛋糕',0],['手機','電話',1],['鼓','打鼓',1],['貓','貓咪',1],
    ['貓','貓頭鷹',0],['鉛筆','原子筆',0],['書','書桌',0],['魚','鱷魚',0],['馬','河馬',0],['熊','熊貓',0],['雨傘','降落傘',0],
    ['貓','一隻貓',1],['貓','３隻貓',1],['狗','小狗',1],['鉛筆','一枝筆',1],['書','兩本書',1],['花','一朵花',1],['愛心','一顆心',1],['手機','一支手機',1],['籃球','一顆球',0],['貓','一隻貓頭鷹',0],['船','帆船',1],['羊','綿羊',1],['雞','公雞',1],['牛','乳牛',1],['牛','牛奶',0],
    [12,'12',1],[12,'１２',1],[12,'12格',1],[12,'第12格',1],[12,'第１２個',1],[12,'第十二格',1],[12,'2格',0],[12,'第13格',0]];   // 題目是數字＝「○○是第幾個」
  const wrong = T.filter(([q, a, want]) => (q > 0 ? m.right({seq: '0'}, {ty: 'n', k: q - 1}, a) : m.right({seq: String(id(q))}, {ty: 'w', k: 0}, a)) !== !!want);
  if(wrong.length) bad('FE-10', f + ' 判答不符：' + wrong.map(([q, a, w]) => q + '←' + a + (w ? ' 應該算' : ' 不該算')).join('、'));
  ok(f + ' 抽題與判答 ' + T.length + ' 例');
}

(async () => {
  const infos = walk('test/games').filter(f => f.endsWith('/info.js'));
  for(const f of infos) await checkHelp(f).catch(e => bad('FE-25', f + ' 讀不到：' + e.message));
  ok('主持步驟 ' + infos.length + ' 個遊戲');
  for(const f of ['test/games/dg/quiz.js', 'games/dg/quiz.js'].filter(has)) await checkDg(f).catch(e => bad('FE-10', f + ' 跑不起來：' + e.message));
  console.log('\n' + (fail ? '✗ ' + fail + ' 項失敗' : '✓ 沒有失敗') + (warn ? '，' + warn + ' 項要看過' : '') + '。手動回歸見 ISSUES.md。');
  process.exit(fail ? 1 : 0);
})();
