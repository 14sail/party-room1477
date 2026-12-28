# 專案須知

給姊妹們聚會用的遊戲平台。2026/12 從 weekly-sport（運動排程站）搬出來獨立，資料庫也是新的。

| 檔案 | 內容 |
|---|---|
| `admin-game.html` | 管理入口：管理者用電子郵件帳號登入，開房、發主持人連結、換入場碼、遊戲庫 |
| `room.html` | 遊戲房間（主持人／玩家／電視觀賽），見 `SPEC.md` 第 4 節 |
| `charades.html` | 比手畫腳（獨立頁：畫面＋按鈕兩台配對），見 `SPEC.md` 第 5 節 |
| `game.html` | 12/17 聚會遊戲（紀念版，不再改）。資料在 `game/`，2026/12 從 weekly-sport 原樣複製過來 |
| `index.html` | 網址根目錄，直接轉到管理入口 |
| `test/*.html` | 各自的測試複本，只有 `firebaseConfig` 不同 |
| `game-sfx/`、`game-chars/` | 音效與角色圖（`game-chars/px/` 是 CC0，授權見裡面的 LICENSE.txt） |
| `firebase-rules.json` | 資料庫規則，正式與測試兩個專案部署同一份 |
| `test/` 的 `config.js`、`shared/`、`admin/`、`charades/`、`games/` | 拆出來的程式與樣式，哪個檔放什麼見 `SPEC.md` 第 1 節。正式站發布時才會有同樣的資料夾 |
| `tools/regress.cjs` | 回歸檢查 |
| `tools/pages.cjs` | 開頁測試：用假資料庫把頁面按過一遍，可跟舊版逐畫面比對 |
| `.claude/agents/` | 代理團隊的角色檔 |
| `.claude/hooks/` | 自動把關，設定在 `.claude/settings.json`：`lock-production` 鎖正式站與紀念版、`regress-after-edit` 改完就檢查、`reveal-in-vscode` 改完在 VS Code 跳到改動處、`before-done` 收工前提醒檢查與記錄 |
| `.githooks/pre-push` | 推送前自動跑回歸檢查，沒過就擋下。每份 clone 要啟用一次：`git config core.hooksPath .githooks` |

- Firebase 專案：正式 `party-room1477`、測試 `party-room1477-test`（都在新加坡機房、免費方案）。
- 網址：正式 https://14sail.github.io/party-room1477/ ，測試 https://14sail.github.io/party-room1477/test/

## 動手之前

**先讀 `SPEC.md`，再讀 `ISSUES.md` 裡跟這次改動有關的那一節。**
`ISSUES.md` 記著真的發生過的問題，以及怎麼確認它沒有再發生。

## 每次改動的固定動作

1. 改 `test/` 底下的檔案，不要直接改正式站
2. 跑 `node tools/regress.cjs` 和 `node tools/pages.cjs`，失敗要修好才能推；再照 `ISSUES.md` 的「手動回歸」檢查這次動到的領域
3. 改到顏色就算對比（小字 4.5:1）；改到可點元素就確認 44px
4. 推測試站 → 使用者驗證 → 搬正式站
5. 搬正式站時保留原本的 `firebaseConfig`，搬完 `regress.cjs` 要沒有失敗。拆過檔的頁面搬 `config.js` 以外的全部；沒拆的 `diff` 差異為 14 行。聚會當天不發布
6. 改了 `firebase-rules.json` 就兩個專案都部署
7. 修了新的問題，就在 `ISSUES.md` 加一條；同一個問題第二次出現，要升級成 `regress.cjs` 的檢查或共用函式，不要只是再修一次

## 代理團隊

跟使用者對話的這個工作階段是**主導**：釐清需求、拆工作、派工、整合、推測試站、回報。使用者已同意用這個團隊開發，符合下面條件時直接派工，不用每次再問。

| 角色 | 負責 |
|---|---|
| `dev-backend` | 規則、資料結構、寫入方式 |
| `dev-frontend` | 遊戲流程、判分、計時、音效與語音 |
| `dev-ui` | 版面、配色、觸控、文案、圖示 |
| `checker` | 只檢查不改檔，派工時指定領域 |
| `release` | 搬正式站、部署規則、確認上線 |

**什麼時候派工**
- 小改動（改文案、調顏色、單一小修正）：主導自己做，不派工。
- 跨領域、新遊戲、動到規則或寫入：派工，只派用得到的角色。

**流程**
1. 主導用 `grilling` 跟使用者對齊需求，寫成短規格。**使用者同意才開工。**
2. 開發照「後端 → 前端 → UI」**一個做完再派下一個**。遊戲都在 `room.html` 同一個檔，同時改會互相蓋掉。
3. `checker` 依動到的領域各派一個，可以同時跑。問題退回原本的開發角色修，修完再檢查那個領域。
4. 主導跑 `regress.cjs`、更新 `SPEC.md`，推測試站；有改規則就先部署到測試專案。給使用者網址和要試的項目。
5. **使用者在測試站驗收、說可以，才派 `release`**，派工時寫明已同意和要搬的檔案。
6. 主導把新問題記進 `ISSUES.md`。

**規矩**
- 派工要寫清楚：目標、規格、要改的檔案、不能動的範圍。角色看不到主導跟使用者的對話。
- 角色回報「完成」不算數，主導要自己看過 `git diff` 再往下走。
- 測試站只有一個，一次只驗收一項改動。
- 推送前檢查沒過就修好，不能用 `--no-verify` 跳過。
- 正式站頁面被 `lock-production` 鎖住，只有 `release` 能改；`game.html` 誰都不能改。被擋下就照規矩走，不要換方法繞過。

## 使用者的偏好

- **不用 emoji**，圖示一律內嵌 SVG（離線也要畫得出來）
- 文案要短。能三個字講完就不要寫一句話
- 說明性的長句放進說明，不要放在操作畫面上
- 主要使用情境是**手機**；電視畫面是橫向大字。桌機的優化不能犧牲手機
