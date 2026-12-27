// 把 dist/ 補成不需要後端的完整靜態網站（給 Cloudflare Workers / Pages 等靜態主機）：
//   dist/data/<版本>/ 前端用的資料：索引、搜尋文字、分區的店家內容（見 server/site-files.js）
//   dist/data.json   整份店家資料（給外部使用，網站本身不讀）
//   dist/images/     店家照片
//   dist/_headers    照片快取設定
// 先跑 npm run build（vite），通常直接用 npm run build:static 一起跑。
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, IMG_DIR, DIST_DIR } from "../server/paths.js";
import { buildDataset } from "../server/api.js";
import { buildSiteFiles, injectVersion } from "../server/site-files.js";

if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  console.error("找不到 dist/index.html，請先執行 npm run build");
  process.exit(1);
}
if (!fs.existsSync(DB_PATH)) {
  console.error(`找不到 ${DB_PATH}，請先執行 npm run fetch-data`);
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const dataset = buildDataset(db);
const json = JSON.stringify(dataset);
fs.writeFileSync(path.join(DIST_DIR, "data.json"), json);
console.log(`dist/data.json（${(json.length / 1048576).toFixed(1)} MB）`);

const { version, files } = buildSiteFiles(dataset);
const dataDir = path.join(DIST_DIR, "data");
fs.rmSync(dataDir, { recursive: true, force: true });
fs.mkdirSync(path.join(dataDir, version, "s"), { recursive: true });
for (const [name, body] of files) fs.writeFileSync(path.join(dataDir, version, name), body);
const htmlPath = path.join(DIST_DIR, "index.html");
fs.writeFileSync(htmlPath, injectVersion(fs.readFileSync(htmlPath, "utf8"), version));
console.log(`dist/data/${version}/（${files.size} 個檔，索引 ${(Buffer.byteLength(files.get("index.json")) / 1024).toFixed(0)} KB）`);

fs.cpSync(IMG_DIR, path.join(DIST_DIR, "images"), { recursive: true });
const nImg = fs.readdirSync(IMG_DIR, { recursive: true }).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).length;
console.log(`dist/images/（${nImg} 張照片）`);

fs.writeFileSync(path.join(DIST_DIR, "_headers"), `/images/*
  Cache-Control: public, max-age=2592000
/data/*
  Cache-Control: public, max-age=86400
`);
console.log("dist/_headers");
