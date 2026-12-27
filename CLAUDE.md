# 台灣 Foodie 美食地圖

React + Vite 前端、Node（`node:sqlite`）資料處理，打包成純靜態網站放在 Cloudflare。安裝、部署與 API 說明在 [README.md](README.md)，這裡只寫改東西時要知道的事。

## 指令

```bash
npm run fetch-data     # 第一次：從最新 GitHub Release 下載 data/（food.db + 照片）
npm run dev            # http://localhost:3000
npm run prices         # 把價格清單 Excel 套用到 data/food.db（可重複執行）
npm run build:static   # 套用 Excel、打包前端、產生完整的 dist/
```

沒有自動化測試。改完用 `npm run build:static` 確認能打包，並看輸出的店數和 ⚠ 警告是否合理。

## 資料流程

1. 基礎資料 `data/food.db` 和照片來自 GitHub Release，不進 git。
2. 根目錄的 `*價格清單*.xlsx` 是店家資料的來源。`scripts/prices.mjs` 會挑**檔名日期最新**的一份；同日期時看修改時間。
3. `scripts/clean-rows.mjs` 先整理：排除歇業和已刪除的店、合併同縣市同區同名的列、從地址補縣市和區。
4. `scripts/build-static.mjs` 用 `server/api.js`、`server/site-files.js` 產生 `dist/data/<版本>/`。

店家的識別鍵是「縣市|區|店名」。沒有縣市、也無法從地址補出來的列不會上網站，所以 Excel 列數會比網站店數多。

## 常見工作

**刪除店家**：兩個地方都要改。
- 從目前使用的 Excel「實際價格清單」工作表刪列，並更新「覆蓋統計」。
- 把鍵加進 `scripts/excluded-shops.json` 並寫原因，否則之後匯入由舊版合併的清單時會再出現。

**換照片**：改 `scripts/photo-overrides.json`。`hidden` 撤掉不是店家的照片，`replace` 指定替代的網路圖；鍵是照片檔名或「縣市|區|店名」。

**店數改變後**：執行 `node scripts/readme-map.mjs` 重畫 `docs/map-*.svg`，並更新 README 裡的店數。

## 注意事項

- 「推薦人數」欄算的是 `foodie來源` 的來源數。`Threads林口龜山貼文` 整批只算 1 個來源，實際推薦次數在備註的「提及N次」。
- 前端查詢在 `web/src/localApi.js`，Node 版在 `server/api.js`，兩邊的篩選行為和回傳格式要一致。
- 根目錄有多份未進 git 的舊版 Excel。加入新檔前先確認 `npm run prices` 印出的檔名是要用的那份。
- push 到 `main` 會自動重新部署正式網站，push 前先問過使用者。
