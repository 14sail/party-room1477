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
| `tools/regress.cjs` | 回歸檢查 |

- Firebase 專案：正式 `party-room1477`、測試 `party-room1477-test`（都在新加坡機房、免費方案）。
- 網址：正式 https://14sail.github.io/party-room1477/ ，測試 https://14sail.github.io/party-room1477/test/

## 動手之前

**先讀 `SPEC.md`，再讀 `ISSUES.md` 裡跟這次改動有關的那一節。**
`ISSUES.md` 記著真的發生過的問題，以及怎麼確認它沒有再發生。

## 每次改動的固定動作

1. 改 `test/` 底下的檔案，不要直接改正式站
2. 跑 `node tools/regress.cjs`，失敗要修好才能推；再照 `ISSUES.md` 的「手動回歸」檢查這次動到的領域
3. 改到顏色就算對比（小字 4.5:1）；改到可點元素就確認 44px
4. 推測試站 → 使用者驗證 → 搬正式站
5. 搬正式站時保留原本的 `firebaseConfig`，搬完 `regress.cjs` 要沒有失敗，`diff` 差異為 14 行
6. 改了 `firebase-rules.json` 就兩個專案都部署
7. 修了新的問題，就在 `ISSUES.md` 加一條；同一個問題第二次出現，要升級成 `regress.cjs` 的檢查或共用函式，不要只是再修一次

## 使用者的偏好

- **不用 emoji**，圖示一律內嵌 SVG（離線也要畫得出來）
- 文案要短。能三個字講完就不要寫一句話
- 說明性的長句放進說明，不要放在操作畫面上
- 主要使用情境是**手機**；電視畫面是橫向大字。桌機的優化不能犧牲手機
