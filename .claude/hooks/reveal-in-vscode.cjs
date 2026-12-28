// 改完就在 VS Code 打開並跳到改動的那一行（PostToolUse hook），檔案樹會跟著展開。打不開也不影響改檔。
// shortcut: 只看得到編輯工具的改動，用指令改檔的不會跳；要涵蓋時改成比對 git diff。
const path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
let input = '';
process.stdin.on('data', d => input += d);
process.stdin.on('end', () => {
  const {tool_input, tool_response} = JSON.parse(input);
  if(!tool_input?.file_path) return;
  const file = path.resolve(ROOT, tool_input.file_path), rel = path.relative(ROOT, file);
  if(rel.startsWith('..') || path.isAbsolute(rel)) return; // 專案外的檔案（暫存、記憶）不開
  const hunk = tool_response?.structuredPatch?.[0];
  // 每段前面帶幾行沒改的內容，跳過才是真正改到的那行
  const line = hunk ? hunk.newStart + Math.max(0, hunk.lines.findIndex(l => /^[+-]/.test(l))) : 1;
  const cmd = `code -r -g "${file}:${line}"`;
  if(process.argv[2] === '--dry') return console.log(cmd);
  cp.spawnSync(cmd, {shell: true, stdio: 'ignore', timeout: 8000, windowsHide: true}); // Windows 的 code 是 .cmd，要經過 shell
});
