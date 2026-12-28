// 鎖正式站（PreToolUse hook）：根目錄的頁面、設定與程式資料夾只有「發布」代理能改；紀念版 game.html（含測試版）誰都不能改。
// shortcut: 指令只認得常見的寫檔方式（>、sed -i、cp、mv、rm、tee、git checkout、PowerShell 寫檔），
//           自己寫程式改檔擋不到；要完全擋住得改用檔案權限。
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');

function check(file, cwd, agent){
  const p = file.replace(/^\/([a-z])\//i, '$1:/');
  const rel = path.relative(ROOT, path.resolve(cwd, p)).replace(/\\/g, '/').toLowerCase();
  if(rel === 'game.html' || rel === 'test/game.html') return rel + ' 是 12/17 紀念版，不能再改。';
  if(/^([\w-]+\.html|config\.js|(shared|room|games|admin|charades)(\/.*)?)$/.test(rel) && agent !== '發布')
    return rel + ' 是正式站，只有「發布」代理能改。請改 test/' + rel + '，使用者在測試站驗收同意後再派「發布」搬。';
  return null;
}

// 把一段指令拆成字詞，找出它會寫入的檔案
function targets(words){
  const out = [], cmd = (words[0] || '').toLowerCase(), args = [];
  for(let i = 1; i < words.length; i++) /^\d*>{1,2}$/.test(words[i]) ? out.push(words[++i] || '') : args.push(words[i]);
  const files = args.filter(a => !a.startsWith('-'));
  if(/^(sed|perl)$/.test(cmd) ? args.some(a => /^-\w*i|^--in-place/.test(a))
    : /^(tee|rm|mv|truncate|del|set-content|add-content|out-file|clear-content|remove-item|move-item)$/.test(cmd)) out.push(...files);
  else if(/^(cp|copy|copy-item)$/.test(cmd)){
    const dest = files[files.length - 1] || '';
    out.push(dest, ...files.slice(0, -1).map(f => path.posix.join(dest.replace(/\\/g, '/'), path.basename(f))));   // 目的地是資料夾
  }
  else if(cmd === 'git' && /^(checkout|restore|rm|mv)$/.test(files[0])) out.push(...files.slice(1));
  return out;
}

function checkCommand(command, cwd, agent){
  const words = [[]];
  for(const m of command.matchAll(/"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'|(\d*>{1,2})(?!&)|(&&|\|\||[;|\n])|([^\s"';|&>]+)/g)){
    if(m[4]) words.push([]);
    else words[words.length - 1].push(m[1] ?? m[2] ?? m[3] ?? m[5]);
  }
  for(const w of words){
    if(/^(cd|set-location)$/i.test(w[0] || '') && w[1]) cwd = path.resolve(cwd, w[1].replace(/^\/([a-z])\//i, '$1:/'));
    for(const t of targets(w)){ const why = t && check(t, cwd, agent); if(why) return why; }
  }
  return null;
}

let input = '';
process.stdin.on('data', d => input += d);
process.stdin.on('end', () => {
  const h = JSON.parse(input), t = h.tool_input || {}, cwd = h.cwd || ROOT;
  const why = t.command ? checkCommand(t.command, cwd, h.agent_type) : t.file_path ? check(t.file_path, cwd, h.agent_type) : null;
  if(why) process.stdout.write(JSON.stringify({hookSpecificOutput: {hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why}}));
});
