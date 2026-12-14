// npm run dev   開發模式（Vite 熱更新，掛在同一個 port）
// npm start     正式模式（先 npm run build，提供 dist/）
import fs from "node:fs";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, IMG_DIR, WEB_DIR, DIST_DIR } from "./paths.js";
import { createApi, buildDataset } from "./api.js";

const dev = process.argv.includes("--dev");
const PORT = Number(process.env.PORT) || 3000;

if (!fs.existsSync(DB_PATH)) {
  console.error(`找不到資料庫 ${DB_PATH}，請先執行：npm run import`);
  process.exit(1);
}
const db = new DatabaseSync(DB_PATH, { readOnly: true });

const app = express();
app.use("/api", createApi(db));
// 前端一次載入整份資料、在瀏覽器裡篩選（和 Cloudflare 靜態版共用同一份前端）
const dataset = JSON.stringify(buildDataset(db));
app.get("/data.json", (_req, res) => res.type("json").send(dataset));
app.use("/images", express.static(IMG_DIR, { maxAge: "30d", immutable: true }));

if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({ root: WEB_DIR, server: { middlewareMode: true }, appType: "spa" });
  app.use(vite.middlewares);
} else {
  if (!fs.existsSync(DIST_DIR)) {
    console.error("找不到 dist/，請先執行：npm run build（或用 npm run dev）");
    process.exit(1);
  }
  app.use(express.static(DIST_DIR));
}

app.listen(PORT, () => console.log(`台灣 Foodie 美食地圖：http://localhost:${PORT}${dev ? "（開發模式）" : ""}`));
