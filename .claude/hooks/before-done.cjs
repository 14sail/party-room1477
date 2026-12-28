// 收工前把關（Stop hook）：這次對話改了程式、還沒推上去時，補跑回歸檢查，並提醒檢查與記錄。
// 同一份改動只提醒一次；純問答、或只是剛好有沒推的改動，不提醒。
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../..');
const git = (...a) => cp.spawnSync('git', a, {cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26}).stdout || '';
const CODE = ['test', 'firebase-rules.json', ':(glob)*.html', 'config.js', 'shared', 'room', 'games', 'admin', 'charades'];
const PAGE = /\.html$|firebase-rules\.json$|(config|(shared|room|games|admin|charades)[\\/].*)\.(js|css)$/;

// 從對話紀錄看：這次有沒有改程式、最後一次改動之後有沒有檢查過
function history(file){
  let edited = false, checked = false;
  for(const line of fs.readFileSync(file, 'utf8').split('\n')){
    let e; try{ e = JSON.parse(line); }catch(_){ continue; }
    if(e.type !== 'assistant' || !Array.isArray(e.message?.content)) continue;
    for(const b of e.message.content){
      if(b.type !== 'tool_use') continue;
      const i = b.input || {};
      if(/^(Edit|Write)$/.test(b.name) ? PAGE.test(i.file_path || '')
        : /^(Bash|PowerShell)$/.test(b.name) ? /\.html|firebase-rules|test[\\/]/.test(i.command || '') && /sed -i|>|\bcp\b|\bmv\b|write|Set-Content|Copy-Item/i.test(i.command)
        : b.name === 'Agent' && /^(後端|前端|介面)$/.test(i.subagent_type || '')){ edited = true; checked = false; }
      if((b.name === 'Agent' && i.subagent_type === '檢查') || (b.name === 'Skill' && /ponytail-review|code-review/.test(i.skill || ''))) checked = true;
    }
  }
  return {edited, checked};
}

let input = '';
process.stdin.on('data', d => input += d);
process.stdin.on('end', () => {
  const h = JSON.parse(input);
  if(h.stop_hook_active || (h.background_tasks || []).length || !fs.existsSync(h.transcript_path || '')) return;
  const diff = git('diff', 'origin/main', '--', ...CODE) + git('ls-files', '--others', '--exclude-standard', '--', ...CODE);
  if(!diff) return;
  const {edited, checked} = history(h.transcript_path);
  if(!edited) return;

  const stamp = path.resolve(ROOT, git('rev-parse', '--git-path', 'before-done').trim());
  const hash = crypto.createHash('sha1').update(diff).digest('hex');
  if(fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === hash) return;

  const todo = [];
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/regress.cjs')], {encoding: 'utf8'});
  if(r.status !== 0) todo.push('回歸檢查沒過，先修好：\n' + r.stdout.split('\n').filter(l => l.startsWith('✗')).join('\n'));
  else fs.writeFileSync(stamp, hash);   // 沒過就不記，下次還要再擋
  if(!checked) todo.push('這份改動還沒檢查過。跨領域、動到規則或寫入的，派「檢查」看相關領域，再用 ponytail:ponytail-review 找多餘的程式。改文案、調顏色這類小改動可以跳過，但要跟使用者說沒有另外檢查。');
  if(!git('diff', 'origin/main', '--', 'ISSUES.md')) todo.push('如果這次是修問題，在 ISSUES.md 加一條（症狀、根因、做法、回歸）。不是修問題就略過。');
  if(todo.length) process.stdout.write(JSON.stringify({decision: 'block', reason: '[收工前把關] 如果工作還沒做完、正在等使用者回答，照常結束這一輪即可。否則先處理：\n- ' + todo.join('\n- ')}));
});
