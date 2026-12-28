#!/usr/bin/env node
// 自動開頁測試：用假資料庫真的打開測試站的頁面，照 tools/pages/scenarios/ 的步驟玩一遍。
//   node tools/pages.cjs                     全部跑
//   node tools/pages.cjs c24 room            只跑名字符合的
//   node tools/pages.cjs --against=HEAD      再跟某個版本比：列出畫面、樣式、音效、資料不同的步驟
// 第一次用要先安裝：npm install，再 npx playwright install chromium-headless-shell
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const { chromium } = require('playwright');
const { ESLint } = require('eslint');
const { World } = require('./pages/world.cjs');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const against = (args.find((a) => a.startsWith('--against=')) || '').slice(10);
const only = args.filter((a) => !a.startsWith('--'));
// 頁面程式可以直接用的瀏覽器功能；用了新的就加在這裡
const BROWSER = (
  'window document location history navigator localStorage console crypto fetch performance matchMedia setTimeout clearTimeout ' +
  'setInterval clearInterval addEventListener scrollTo innerWidth innerHeight URL URLSearchParams CSS speechSynthesis SpeechSynthesisUtterance'
).split(' ');
const dir = path.join(__dirname, 'pages/scenarios');
const scenarios = fs
  .readdirSync(dir)
  .map((f) => ({ name: f.replace('.cjs', ''), run: require(path.join(dir, f)) }))
  .filter((s) => !only.length || only.some((o) => s.name.includes(o)));
if (!scenarios.length) {
  console.log('✗ 沒有這個情境：' + only.join(' '));
  process.exit(1);
}

function exportVersion(ref) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  const tar = path.join(out, 'x.tar');
  cp.execFileSync('git', ['archive', '-o', tar, ref], { cwd: ROOT });
  cp.execFileSync('tar', ['-xf', 'x.tar'], { cwd: out });
  return out;
}

async function play(browser, root, scenario) {
  const world = new World(browser, root, { styles: !!against });
  let error = null;
  try {
    await scenario.run(world);
  } catch (e) {
    error = e;
  }
  await world.close();
  return { snaps: world.snaps, problems: world.problems.concat(error ? [error.stack || error.message] : []) };
}

// 第一個不同的地方，前後各留一點
function firstDiff(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return (
    '\n      舊 …' + a.slice(Math.max(0, i - 60), i + 100) + '\n      新 …' + b.slice(Math.max(0, i - 60), i + 100)
  );
}

function compare(before, after) {
  const out = [];
  if (before.length !== after.length) out.push('步驟數不同：舊 ' + before.length + '，新 ' + after.length);
  before.forEach((a, i) => {
    const b = after[i];
    if (!b) return;
    for (const k of ['title', 'url', 'html'])
      if (a[k] !== b[k]) return out.push(a.label + ' 的 ' + k + ' 不同' + firstDiff(a[k], b[k]));
    if (a.heard.join() !== b.heard.join())
      out.push(a.label + ' 的聲音不同\n      舊 ' + a.heard.join('、') + '\n      新 ' + b.heard.join('、'));
    const bad = a.styles.filter(([, s], j) => !b.styles[j] || s !== b.styles[j][1]);
    if (!bad.length) return;
    const [who, s] = bad[0];
    out.push(
      a.label +
        ' 有 ' +
        bad.length +
        ' 個元素樣式不同，第一個是 ' +
        who +
        firstDiff(s, (b.styles[a.styles.indexOf(bad[0])] || ['', ''])[1]),
    );
  });
  return out;
}

// 漏寫 import、名字打錯：不一定每個分支都會被情境跑到，所以先整份掃過
async function lint() {
  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: true,
    overrideConfig: {
      files: ['test/**/*.js'],
      ignores: ['test/shared/qrcode-lib.js'],
      linterOptions: { reportUnusedDisableDirectives: 'off' },
      rules: {
        'no-undef': 'error',
        'no-unused-vars': ['error', { caughtErrors: 'none', args: 'none' }],
        'no-dupe-keys': 'error',
      },
      languageOptions: { globals: Object.fromEntries(BROWSER.map((k) => [k, 'readonly'])) },
    },
  });
  const bad = (await eslint.lintFiles(['test/**/*.js'])).flatMap((f) =>
    f.messages.map((m) => path.relative(ROOT, f.filePath) + ':' + m.line + ' ' + m.message),
  );
  console.log((bad.length ? '✗' : '✓') + ' 程式掃描' + bad.map((b) => '\n    ' + b).join(''));
  return bad.length;
}

(async () => {
  const old = against && exportVersion(against);
  const browser = await chromium.launch();
  let failed = await lint();
  const queue = scenarios.slice();
  // 同時跑幾個情境：彼此資料庫獨立，不會互相影響
  const worker = async () => {
    for (let s; (s = queue.shift());) {
      const start = Date.now();
      const [now, was] = await Promise.all([play(browser, ROOT, s), old && play(browser, old, s)]);
      const diffs = was ? compare(was.snaps, now.snaps) : [];
      const bad = now.problems.length > 0;
      if (bad || diffs.length) failed++;
      console.log(
        (bad ? '✗ ' : diffs.length ? '≠ ' : '✓ ') +
          s.name +
          '（' +
          now.snaps.length +
          ' 個畫面，' +
          ((Date.now() - start) / 1000).toFixed(1) +
          ' 秒）',
      );
      now.problems.slice(0, 5).forEach((p) => console.log('    ' + p));
      if (was && was.problems.length) console.log('    舊版也有錯：' + was.problems[0]);
      diffs.slice(0, 6).forEach((d) => console.log('    ' + d));
      if (diffs.length > 6) console.log('    …還有 ' + (diffs.length - 6) + ' 處');
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, Math.max(2, os.cpus().length >> 1)) }, worker));
  await browser.close();
  if (old) fs.rmSync(old, { recursive: true, force: true });
  console.log(failed ? '\n✗ ' + failed + ' 個地方有問題' : '\n✓ 開頁測試全部通過');
  process.exit(failed ? 1 : 0);
})();
