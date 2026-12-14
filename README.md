# 台灣 Foodie 美食地圖（SQLite + React）

由原本 143 MB 的單檔網頁（`part-aa`～`part-af` 分割的 zip）轉成：

- **資料庫**：`data/food.db`（SQLite，用 Node 內建的 `node:sqlite`，免編譯）
- **照片**：`data/images/<id>.jpg`（原本內嵌的 base64 抽成檔案）
- **後端**：Express API（`server/`）
- **前端**：React + Vite（`web/`），外觀與功能沿用原網頁

需要 Node.js 22.13 以上（建議 24）。

## 使用

```bash
npm install
npm run import   # 從 part-a? 匯入 → data/food.db + data/images/（可重跑，會重建）
npm run prices   # 只更新實際價格：讀根目錄最新的 *價格清單*.xlsx（import 時也會自動套用）
npm run dev      # 開發模式：http://localhost:3000（前端熱更新）
# 或
npm run build && npm start   # 正式模式
```

`npm run import -- <資料夾或 .html>` 可指定其他來源。

## 資料表

| 表 | 內容 |
|---|---|
| `shops` | 1,423 家店：縣市、區、店名、類型、料理分類 `category`、Google 星數、五星活動、照片檔名、實際價格（招牌菜 `dish`/`dish_price`、人均 `avg_price`、分級 `avg_band`、來源…） |
| `foodies` | 56 位 foodie：handle、排名、追蹤數、備註 |
| `shop_foodies` | 店家 ↔ 推薦的 foodie（多對多） |
| `regions` | 縣市地圖 SVG 路徑與標籤位置（`path` 為 NULL 的是尚無資料的離島） |

## API

| 路徑 | 說明 |
|---|---|
| `GET /api/meta` | 統計、縣市／區筆數、地圖、foodie 名單、料理分類 |
| `GET /api/shops?city=&district=&q=&cat=&price=&star=&sort=rating&facets=1` | 店家列表（`facets=1` 附料理／人均分級數量；`price=1..4` 或 `none` 依實際人均分級） |
| `GET /api/shops/:id` | 單一店家 |
| `GET /api/slot?…` | 拉霸機：符合條件的店數 |
| `GET /api/slot/spin?…` | 拉霸機：抽一家（必中） |
| `GET /images/<id>.jpg` | 店家照片 |
