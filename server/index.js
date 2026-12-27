// npm run dev   開發模式（Vite 熱更新，掛在同一個 port）
// npm start     正式模式（先 npm run build，提供 dist/）
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, IMG_DIR, WEB_DIR, DIST_DIR } from "./paths.js";
import { createApi, buildDataset } from "./api.js";
import { buildSiteFiles, injectVersion } from "./site-files.js";

const dev = process.argv.includes("--dev");
const PORT = Number(process.env.PORT) || 3000;

if (!fs.existsSync(DB_PATH)) {
  console.error(`找不到資料庫 ${DB_PATH}，請先執行：npm run import`);
  process.exit(1);
}
const db = new DatabaseSync(DB_PATH, { readOnly: true });

const app = express();
app.use("/api", createApi(db));
// 前端在瀏覽器裡篩選（和 Cloudflare 靜態版共用同一份前端），資料檔見 site-files.js；data.json 是給外部用的整份資料
const dataset = buildDataset(db);
const site = buildSiteFiles(dataset);
const full = JSON.stringify(dataset);
app.get("/data.json", (_req, res) => res.type("json").send(full));
app.use(`/data/${site.version}`, (req, res) => {
  const body = site.files.get(req.path.slice(1));
  if (body) res.type("json").send(body); else res.status(404).json({ error: "not found" });
});
app.use("/images", express.static(IMG_DIR, { maxAge: "30d", immutable: true }));

if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: WEB_DIR, server: { middlewareMode: true }, appType: "spa",
    plugins: [{ name: "data-version", transformIndexHtml: (html) => injectVersion(html, site.version) }],
  });
  app.use(vite.middlewares);
} else {
  if (!fs.existsSync(DIST_DIR)) {
    console.error("找不到 dist/，請先執行：npm run build（或用 npm run dev）");
    process.exit(1);
  }
  const html = injectVersion(fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8"), site.version);
  app.get(["/", "/index.html"], (_req, res) => res.type("html").send(html));
  app.use(express.static(DIST_DIR, { index: false }));
}

app.listen(PORT, () => console.log(`台灣 Foodie 美食地圖：http://localhost:${PORT}${dev ? "（開發模式）" : ""}`));
