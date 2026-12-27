<h1 align="center">台灣 Foodie 美食地圖</h1>

<p align="center">110 位美食 foodie 推薦的 13,147 家店，用地圖挑縣市、用拉霸機決定今天吃什麼。</p>

<p align="center">
  <a href="https://foodies-share-food.a34434258.workers.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/open-dark.svg">
      <img src="docs/open-light.svg" alt="打開美食地圖" width="264" height="64">
    </picture>
  </a>
  <br>
  <sub>網址：<a href="https://foodies-share-food.a34434258.workers.dev">foodies-share-food.a34434258.workers.dev</a>，免安裝，手機也能用</sub>
</p>

<p align="center"><img src="docs/slot.gif" alt="拉霸機示範：選台南市小吃，拉一下，三個轉輪停在同一家店" width="720"></p>

**English:** A map of about 2,000 restaurants across Taiwan, recommended by 111 Instagram foodies. Browse by city and district, filter by cuisine, price and Google rating, or pull the slot machine to decide what to eat. The interface is in Traditional Chinese. Built with React and Vite, and free to host on Cloudflare.

<a href="https://foodies-share-food.a34434258.workers.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/map-dark.svg">
    <img src="docs/map-light.svg" alt="各縣市推薦店家數：台北市 2,502 家最多，其次台中市 2,495、高雄市 2,164、台南市 1,679、新北市 1,062、桃園市 1,052。點圖片打開美食地圖">
  </picture>
</a>

## 可以做什麼

- **地圖找店**：點縣市、再選區，看這一帶有哪些 foodie 推薦的店。
- **篩選**：依料理分類（咖啡甜點、小吃、火鍋、燒肉、日式…）、用餐時段（早餐、午餐、晚餐，依營業時間推算）、實際人均價位、Google 星數縮小範圍。
- **拉霸機**：設好條件拉一下，一定抽中一家符合條件的店。
- **看是誰推薦的**：每家店都列出推薦它的 foodie 與招牌菜價格。

## 推薦新店、回報歇業

[推薦一家新店](https://github.com/Gary9033/Foodies-share-food/issues/new?template=1-new-shop.yml)，或[回報歇業、資料錯誤](https://github.com/Gary9033/Foodies-share-food/issues/new?template=2-shop-update.yml)。

## 自己架一個

需要 [Node.js](https://nodejs.org/) 22.13 以上（建議 24）。店家資料和照片約 100 MB，放在 [Releases](https://github.com/Gary9033/Foodies-share-food/releases)，不在 git 裡，第 3 步會自動下載。

```bash
# 1. 取得程式碼
git clone https://github.com/Gary9033/Foodies-share-food.git
cd Foodies-share-food

# 2. 安裝套件
npm install

# 3. 下載店家資料（food.db + 1,423 張照片）到 data/
npm run fetch-data

# 4. 打包前端並啟動
npm run build
npm start
```

打開 <http://localhost:3000> 就能用。要換 port：`PORT=8080 npm start`（PowerShell 用 `$env:PORT=8080; npm start`）。

### 用 Docker

```bash
git clone https://github.com/Gary9033/Foodies-share-food.git
cd Foodies-share-food
docker compose up -d
```

打開 <http://localhost:3000>。建置時會自動下載資料，不需要先跑 `fetch-data`，容器重開機後也會自動啟動。

| 想做的事 | 指令 |
|---|---|
| 換 port | `PORT=8080 docker compose up -d` |
| 更新到最新程式和資料 | `git pull && docker compose build --no-cache && docker compose up -d` |
| 看紀錄 | `docker compose logs -f` |
| 停止 | `docker compose down` |

不用 Compose 的話：`docker build -t foodie-map .`，再 `docker run -d -p 3000:3000 foodie-map`。

### 放上 Cloudflare（免費、不需要伺服器）

網站可以打包成純靜態檔案：打開網站只先下載精簡索引（壓縮後約 0.3 MB），店家內容看到時才分區載入，篩選和拉霸都在瀏覽器裡算，所以 Cloudflare Workers 或 Pages 的免費方案就能跑，沒有流量額度問題。

**從 GitHub 自動部署**：fork 這個 repo，到 Cloudflare 後台選 Workers & Pages → Create → Import a repository，選你的 fork，然後設定：

| 設定 | Workers | Pages |
|---|---|---|
| Build command | `npm run fetch-data && npm run build:static` | `npm run fetch-data && npm run build:static` |
| Deploy command | `npx wrangler deploy`（預設值） | 不需要 |
| Build output directory | 不需要（寫在 `wrangler.jsonc`） | `dist` |

之後每次 push 都會自動重新部署。`build` 和 `build:static` 都會先套用 repo 裡的價格清單 Excel，所以只改 Excel 的話，commit 並 push 就會更新網站，不用重新上傳 Release。Node 版本由 `.node-version` 指定。

**從自己電腦部署**：

```bash
npm install
npm run fetch-data
npm run build:static   # 產生 dist/：網頁 + 資料檔 + 照片
npx wrangler login     # 第一次才需要
npx wrangler deploy
```

### 放上其他雲端（Render、Railway、Fly.io、自己的主機…）

能跑 Node 22.13 以上的平台都可以，支援 Docker 的也能直接用專案裡的 `Dockerfile`。

| 設定 | 填入 |
|---|---|
| Build command | `npm install && npm run fetch-data && npm run build` |
| Start command | `npm start` |
| Port | 讀環境變數 `PORT`，多數平台會自動設定 |

## 資料下載

| 檔案 | 內容 | 大小 |
|---|---|---|
| [`food-data.zip`](https://github.com/Gary9033/Foodies-share-food/releases/latest/download/food-data.zip) | `food.db`（SQLite）與 `images/`（店家照片），解壓到 `data/` | 約 102 MB |

`npm run fetch-data` 下載的就是這個檔案。其他用法：

| 情況 | 指令 |
|---|---|
| 已經手動下載好 zip | `npm run fetch-data -- 路徑/food-data.zip` |
| 資料放在別的網址 | `npm run fetch-data -- <網址>`，或設環境變數 `DATA_URL` |
| 已有資料、想換成最新版 | `npm run fetch-data -- --force` |

也可以不用指令，自己把 zip 解壓成 `data/food.db` 和 `data/images/*.jpg`。

## 開發

```bash
npm run dev      # http://localhost:3000，改前端會即時更新
npm run prices   # 讀根目錄最新日期的「*價格清單*.xlsx」：更新實際價格、加入清單裡的新店、移除清單已合併或排除的店，有「foodie名單」工作表就更新 foodie 名單
```

| 資料夾 | 內容 |
|---|---|
| `server/` | Express 伺服器，用 Node 內建的 `node:sqlite` 讀資料庫（不需編譯任何套件），提供 `/data.json` 與 `/api` |
| `web/` | React + Vite 前端；`src/localApi.js` 載入索引後在瀏覽器裡篩選，店家內容用到才載入 |
| `scripts/` | 匯入、更新價格、下載資料、靜態打包、產生 README 地圖的腳本 |
| `data/` | `food.db` 與 `images/`，由 `fetch-data` 或 `import` 產生，不進 git |

<details>
<summary><strong>資料表</strong></summary>

| 表 | 內容 |
|---|---|
| `shops` | 13,147 家店（其中 11,776 家由價格清單新增，`from_excel = 1`，照片用 Excel「圖片網址」欄的網路圖）：縣市、區、店名、類型、料理分類 `category`、Google 星數、五星活動、照片檔名、實際價格（招牌菜 `dish`/`dish_price`、人均 `avg_price`、分級 `avg_band`、來源…） |
| `foodies` | 110 位 foodie：handle、排名、追蹤數、備註；價格清單 Excel 有「foodie名單」工作表時，以它整份取代並依追蹤數重排 |
| `shop_foodies` | 店家 ↔ 推薦的 foodie（多對多） |
| `regions` | 縣市地圖 SVG 路徑與標籤位置（`path` 為 NULL 的是尚無資料的離島） |

</details>

<details>
<summary><strong>API</strong></summary>

網站本身用 `/data/<版本>/` 底下的分檔（見 `server/site-files.js`）。`/data.json`（全部店家 + 首頁資料）給想自己串接資料的人用；下面的 `/api` 只在 Node 版提供。`web/src/localApi.js` 在瀏覽器裡實作了同樣的查詢，回傳格式相同。

| 路徑 | 說明 |
|---|---|
| `GET /data.json` | 整份資料：`meta`（同 `/api/meta`）與 `shops`（全部店家） |
| `GET /api/meta` | 統計、縣市／區筆數、地圖、foodie 名單、料理分類 |
| `GET /api/shops?city=&district=&q=&cat=&meal=&price=&star=&nothreads=1&sort=rating&facets=1` | 店家列表（`facets=1` 附料理／時段／人均分級數量；`meal=早餐`、`午餐`、`晚餐` 或 `none`（時段不明）；`price=1..4` 或 `none` 依實際人均分級；`nothreads=1` 隱藏只有 Threads 推薦的店） |
| `GET /api/shops/:id` | 單一店家 |
| `GET /api/slot?…` | 拉霸機：符合條件的店數 |
| `GET /api/slot/spin?…` | 拉霸機：抽一家（必中） |
| `GET /images/<id>.jpg` | 店家照片 |

</details>

<details>
<summary><strong>從原始網頁重建資料</strong></summary>

`data/` 最初是從一個 143 MB 的單檔網頁匯入的（分割成 `part-aa`～`part-af` 的 zip，不在 repo 裡）。有原始檔才需要這一步：

```bash
npm run import                      # 讀根目錄的 part-a?，重建 data/food.db 與 data/images/
npm run import -- <資料夾或 .html>    # 指定其他來源
```

</details>

<details>
<summary><strong>發佈新版資料（維護者）</strong></summary>

1. 更新 `data/` 後重新打包成 `food-data.zip`，`food.db` 和 `images/` 要放在 zip 的最上層。
2. 在 GitHub 建立新的 Release，上傳成附件，檔名維持 `food-data.zip`。`fetch-data` 會自動抓最新的 Release。
3. 店家數有變的話，執行 `node scripts/readme-map.mjs` 重畫 README 的地圖。

</details>

## 授權

程式碼採用 [MIT 授權](LICENSE)。店家照片、店家資料（包含 Releases 的 `food-data.zip` 和價格清單 Excel）以及 foodie 的貼文內容不在 MIT 授權範圍內，權利屬於各自的權利人。
