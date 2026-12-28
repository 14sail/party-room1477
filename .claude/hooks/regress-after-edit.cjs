// 改完就檢查（PostToolUse hook）：改到頁面、頁面的程式與樣式、規則檔或檢查程式時跑 tools/regress.cjs，有失敗就交給 Claude 當場修。
// shortcut: 只看得到編輯工具的改動，用指令改檔的由 before-done.cjs 收工前補跑。
const path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
let input = '';
process.stdin.on('data', d => input += d);
process.stdin.on('end', () => {
  const file = path.relative(ROOT, path.resolve(ROOT, JSON.parse(input).tool_input?.file_path || '')).replace(/\\/g, '/');
  if(!/^(test\/)?([\w-]+\.html|config\.js|(shared|room|games|admin|charades)\/.+\.(js|css))$|^firebase-rules\.json$|^tools\/regress\.cjs$/i.test(file)) return;
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/regress.cjs')], {encoding: 'utf8'});
  if(r.status === 0) return;
  const lines = (r.stdout + r.stderr).split('\n').filter(l => l.startsWith('✗')).join('\n') || r.stderr;
  process.stderr.write('回歸檢查沒過，請先修好再繼續：\n' + lines);
  process.exitCode = 2;
});
