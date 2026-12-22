// 把 dist/ 補成不需要後端的完整靜態網站（給 Cloudflare Workers / Pages 等靜態主機）：
//   dist/data.json   整份店家資料（前端在瀏覽器裡篩選）
//   dist/images/     店家照片
//   dist/_headers    照片快取設定
// 先跑 npm run build（vite），通常直接用 npm run build:static 一起跑。
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, IMG_DIR, DIST_DIR } from "../server/paths.js";
import { buildDataset } from "../server/api.js";

if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  console.error("找不到 dist/index.html，請先執行 npm run build");
  process.exit(1);
}
if (!fs.existsSync(DB_PATH)) {
  console.error(`找不到 ${DB_PATH}，請先執行 npm run fetch-data`);
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const json = JSON.stringify(buildDataset(db));
fs.writeFileSync(path.join(DIST_DIR, "data.json"), json);
console.log(`dist/data.json（${(json.length / 1048576).toFixed(1)} MB）`);

fs.cpSync(IMG_DIR, path.join(DIST_DIR, "images"), { recursive: true });
const nImg = fs.readdirSync(IMG_DIR, { recursive: true }).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).length;
console.log(`dist/images/（${nImg} 張照片）`);

fs.writeFileSync(path.join(DIST_DIR, "_headers"), `/images/*
  Cache-Control: public, max-age=2592000
`);
console.log("dist/_headers");
