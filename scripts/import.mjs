// 把原本的單檔網頁（part-aa … part-af 分割的 zip，或已解壓的 .html）匯入 SQLite。
//
//   npm run import                 讀專案根目錄的 part-a? 檔
//   npm run import -- <資料夾>      讀該資料夾裡的 part-a? 檔
//   npm run import -- <檔案.html>   直接讀解壓後的 html
//
// 產出：data/food.db（資料庫）與 data/images/<id>.jpg（店家照片）。每次執行都會重建。
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { ROOT, DATA_DIR, IMG_DIR, DB_PATH } from "../server/paths.js";
import { categoryOf } from "../server/categories.js";
import { applyPrices, findPriceFile } from "./prices.mjs";

// ---------- 讀來源 ----------
function loadHtml(src) {
  if (src && src.toLowerCase().endsWith(".html")) return fs.readFileSync(src, "utf8");
  const dir = src || ROOT;
  const parts = fs.readdirSync(dir).filter((f) => /^part-a[a-z]$/.test(f)).sort();
  if (!parts.length) throw new Error(`在 ${dir} 找不到 part-a? 分割檔`);
  console.log(`合併 ${parts.length} 個分割檔：${parts.join(", ")}`);
  const zip = Buffer.concat(parts.map((f) => fs.readFileSync(path.join(dir, f))));
  return unzipHtml(zip);
}

// 只讀 zip 的中央目錄、解出第一個 .html（不需外部套件）
function unzipHtml(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("不是完整的 zip（找不到結尾目錄，分割檔是否缺少？）");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip 中央目錄格式錯誤");
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!name.toLowerCase().endsWith(".html")) continue;
    const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const data = buf.subarray(start, start + csize);
    console.log(`解壓 ${name}`);
    if (method === 8) return zlib.inflateRawSync(data).toString("utf8");
    if (method === 0) return data.toString("utf8");
    throw new Error(`不支援的壓縮方式 ${method}`);
  }
  throw new Error("zip 裡沒有 .html");
}

// ---------- 從 <script> 取出資料 ----------
// 原網頁把資料寫成 `var NAME=<字面值>;\n`，字串裡不會有換行，所以第一個 ";\n" 就是結尾。
function grab(script, name) {
  const key = `var ${name}=`;
  const start = script.indexOf(key);
  if (start < 0) throw new Error(`找不到 ${name}`);
  const from = start + key.length;
  const end = script.indexOf(";\n", from);
  const text = script.slice(from, end);
  try {
    return JSON.parse(text);
  } catch {
    // FOODIES 是 JS 物件字面值（鍵名沒加引號），補上引號後再解析
    return JSON.parse(text.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":'));
  }
}

const html = loadHtml(process.argv[2]);
const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
const SHOPS = grab(script, "SHOPS");
const COUNTIES = grab(script, "COUNTIES");
const EMPTY = grab(script, "EMPTY");
const FOODIES = grab(script, "FOODIES");
const LABEL_POS = grab(script, "LABEL_POS");
const LABEL_TEXT = grab(script, "LABEL_TEXT");
console.log(`讀到 ${SHOPS.length} 家店、${FOODIES.length} 位 foodie、${COUNTIES.length} 個縣市圖形`);

// ---------- 建資料庫 ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.rmSync(IMG_DIR, { recursive: true, force: true });
fs.mkdirSync(IMG_DIR, { recursive: true });
for (const f of [DB_PATH, DB_PATH + "-wal", DB_PATH + "-shm"]) fs.rmSync(f, { force: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
CREATE TABLE shops (
  id              INTEGER PRIMARY KEY,   -- 也是原網頁的預設排序
  city            TEXT NOT NULL,
  district        TEXT NOT NULL,
  name            TEXT NOT NULL,
  type            TEXT,
  note            TEXT,
  category        TEXT NOT NULL,         -- 由 name/type 套 CATS 規則算出
  post_date       TEXT,
  url             TEXT,
  url2            TEXT,
  url2_label      TEXT,
  image           TEXT,                  -- data/images 裡的檔名
  img_src         TEXT,
  img_note        TEXT,
  img_tier        INTEGER,
  gmaps           TEXT,
  hours           TEXT,
  addr            TEXT,
  phone           TEXT,
  site            TEXT,
  offerings       TEXT,
  price           TEXT,
  price_src       TEXT,
  price_band      INTEGER,               -- 1..4 = $..$$$$
  price_band_est  INTEGER,
  price_evidence  TEXT,
  g_checked       TEXT,
  grating         REAL,
  gcount          INTEGER,
  google_status   TEXT,
  grating_src     TEXT,
  promo           TEXT,
  promo_src       TEXT,
  promo_when      TEXT,
  promo_checked   TEXT,
  search_text     TEXT NOT NULL          -- 搜尋用（小寫）
);
CREATE INDEX shops_city_district ON shops(city, district);
CREATE INDEX shops_category ON shops(category);

CREATE TABLE foodies (
  handle  TEXT PRIMARY KEY,
  rank    INTEGER NOT NULL,
  fans    INTEGER NOT NULL,
  note    TEXT
);

CREATE TABLE shop_foodies (
  shop_id INTEGER NOT NULL REFERENCES shops(id),
  handle  TEXT NOT NULL,
  pos     INTEGER NOT NULL,
  PRIMARY KEY (shop_id, handle)
);
CREATE INDEX shop_foodies_handle ON shop_foodies(handle);

-- 縣市：path 為 NULL 的是沒畫進主島圖、也尚無資料的離島
CREATE TABLE regions (
  name     TEXT PRIMARY KEY,
  path     TEXT,
  label    TEXT,
  label_x  REAL,
  label_y  REAL
);
`);

const insShop = db.prepare(`INSERT INTO shops VALUES (${Array(36).fill("?").join(",")})`);
const insSF = db.prepare("INSERT INTO shop_foodies VALUES (?,?,?)");
const insFoodie = db.prepare("INSERT INTO foodies VALUES (?,?,?,?)");
const insRegion = db.prepare("INSERT INTO regions VALUES (?,?,?,?,?)");
const v = (x) => (x === undefined || x === "" ? null : x);

let imgBytes = 0;
db.exec("BEGIN");
SHOPS.forEach((s, i) => {
  const id = i + 1;
  let image = null;
  const m = /^data:image\/(jpeg|png|webp);base64,(.*)$/s.exec(s.img || "");
  if (m) {
    image = `${id}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
    const bytes = Buffer.from(m[2], "base64");
    imgBytes += bytes.length;
    fs.writeFileSync(path.join(IMG_DIR, image), bytes);
  }
  const search = (s.name + s.type + s.note + s.city + s.district + (s.addr || "") +
    (s.offerings || "") + (s.price || "") + s.foodies.join(" ")).toLowerCase();
  insShop.run(
    id, s.city, s.district, s.name, v(s.type), v(s.note), categoryOf(s.name, s.type),
    v(s.date), v(s.url), v(s.url2), v(s.url2Label),
    image, v(s.imgSrc), v(s.imgNote), v(s.imgTier),
    v(s.gmaps), v(s.hours), v(s.addr), v(s.phone), v(s.site), v(s.offerings),
    v(s.price), v(s.priceSrc), s.priceBand || null, v(s.priceBandEst), v(s.priceEvidence),
    v(s.gChecked), s.grating ?? null, s.gcount ?? null, v(s.googleStatus), v(s.gratingSrc),
    v(s.promo), v(s.promoSrc), v(s.promoWhen), v(s.promoChecked),
    search,
  );
  s.foodies.forEach((h, pos) => insSF.run(id, h, pos));
});
for (const f of FOODIES) insFoodie.run(f.handle, f.rank, Number(String(f.fans).replace(/,/g, "")), v(f.note));
for (const c of COUNTIES) {
  const [x, y] = LABEL_POS[c.name] || [c.cx, c.cy];
  insRegion.run(c.name, c.d, LABEL_TEXT[c.name] || c.name.replace(/[市縣]$/, ""), x, y);
}
for (const name of EMPTY) {
  if (!COUNTIES.some((c) => c.name === name)) insRegion.run(name, null, name.replace(/[市縣]$/, ""), null, null);
}
db.exec("COMMIT");

// 有「實際價格清單」Excel 就一併套用（招牌菜價格、人均）
const priceFile = findPriceFile();
if (priceFile) applyPrices(db, priceFile);
else console.warn("找不到 *價格清單*.xlsx，略過實際價格（之後可跑 npm run prices）");
db.exec("VACUUM");

const n = (sql) => db.prepare(sql).get().n;
console.log(`完成：${DB_PATH}`);
console.log(`  shops ${n("SELECT COUNT(*) n FROM shops")}、shop_foodies ${n("SELECT COUNT(*) n FROM shop_foodies")}、` +
  `foodies ${n("SELECT COUNT(*) n FROM foodies")}、regions ${n("SELECT COUNT(*) n FROM regions")}`);
console.log(`  照片 ${n("SELECT COUNT(*) n FROM shops WHERE image IS NOT NULL")} 張，共 ${(imgBytes / 1048576).toFixed(1)} MB → ${IMG_DIR}`);
db.close();
