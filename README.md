# 人生價值拍賣會

給 LINE 群組聚會使用的多人網頁小遊戲。主持人建立房間並分享連結，成員用手機加入，先分配人生價值預算，再一起競標 12 個人生項目。

## 遊戲規則

- 每位玩家有 NT$1,000,000 的人生預算，先分配到 12 個價值項目；所有玩家提交後才開始拍賣。
- 每項拍賣從 20 秒倒數開始，出價可加 NT$10,000 或 NT$20,000。
- 倒數最後 5 秒有人加價，就延長 5 秒；單項拍賣最長 150 秒。
- 時間結束後由最高出價者得標；沒有人出價的項目標示為未成交。
- 全部項目拍賣完成後，顯示得標總覽及預算分配與實際得標的比較。

## 本機開發

需要 Node.js `>=22.13.0`。

```sh
npm ci
npm run dev
```

本機 D1 資料庫與遷移請參考 `drizzle/`、`db/` 與 `drizzle.config.ts`。正式環境的多人房間需要相容的 Worker/D1 執行環境；GitHub 儲存庫只保存原始碼，不提供遊戲資料庫或代管服務。

## 部署

遊戲前端由 GitHub Pages 發布：<https://210taoyuan-star.github.io/life-value-auction/>。多人房間 API 與共享 D1 資料庫仍由 ChatGPT Sites 託管，因此 GitHub Pages 網址可以開啟遊戲，但不直接保存房間資料。

推送到 `main` 後，GitHub Actions 會執行 `npm ci`、`npm run build:pages`，再發布 `dist-pages/`。前端從 GitHub Pages 呼叫目前的遊戲 API；Worker 只允許這個 Pages 網域的跨來源請求。

## 技術

- Next.js 相容層 / Vinext、React、TypeScript
- Cloudflare Worker 與 D1
- Drizzle ORM
