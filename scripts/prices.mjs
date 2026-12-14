// 把「實際價格清單」Excel 寫進 data/food.db 的 shops（招牌菜價格、人均…）。
//
//   npm run prices                    讀專案根目錄最新的 *價格清單*.xlsx
//   npm run prices -- <檔案.xlsx>      指定檔案
//
// npm run import 重建資料庫後也會自動套用。以「縣市＋區＋店名」對到店家。
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { ROOT, DB_PATH } from "../server/paths.js";

// 人均分級（和原本 $～$$$$ 的級距相同）
export const AVG_BANDS = [200, 600, 1500];

export function findPriceFile(dir = ROOT) {
  const files = fs.readdirSync(dir).filter((f) => /價格清單.*\.xlsx$/i.test(f) && !f.startsWith("~$"));
  if (!files.length) return null;
  files.sort((a, b) => fs.statSync(path.join(dir, b)).mtimeMs - fs.statSync(path.join(dir, a)).mtimeMs);
  return path.join(dir, files[0]);
}

// ---------- 最小的 xlsx 讀取（不需外部套件） ----------
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("不是有效的 xlsx（zip）檔");
  const files = new Map();
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = buf.readUInt16LE(eocd + 10); n > 0; n--) {
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const data = buf.subarray(start, start + csize);
    files.set(name, () => (method === 8 ? zlib.inflateRawSync(data) : data).toString("utf8"));
  }
  return files;
}

const unxml = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join("");

// 回傳第一張工作表的列（陣列的陣列，空格為 null）
function readFirstSheet(file) {
  const zip = readZip(fs.readFileSync(file));
  const shared = zip.has("xl/sharedStrings.xml")
    ? [...zip.get("xl/sharedStrings.xml")().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
    : [];
  const sheet = zip.get("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("xlsx 裡找不到第一張工作表");
  const rows = [];
  for (const [, rowXml] of sheet().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attrs, inner] of rowXml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /r="([A-Z]+)\d+"/.exec(attrs)[1].split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = /t="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner || "")?.[1];
      row[col] = t === "inlineStr" ? texts(inner) : t === "s" ? shared[Number(v)] : v != null ? unxml(v) : null;
    }
    rows.push(Array.from(row, (x) => (x === undefined || x === "" ? null : x)));
  }
  return rows;
}

// ---------- 寫進資料庫 ----------
const COLUMNS = {
  dish: "TEXT",            // 招牌菜
  dish_price: "TEXT",      // 招牌菜價格，如 NT$160
  avg_price: "TEXT",       // 人均，如 NT$800–1,100
  avg_basis: "TEXT",       // 人均依據：均消／低消／套餐每人…
  avg_lo: "INTEGER",
  avg_hi: "INTEGER",
  avg_band: "INTEGER",     // 1..4，依 AVG_BANDS 分級（取區間中點）
  price_sources: "TEXT",
  price_links: "TEXT",     // 以換行分隔
  price_checked: "TEXT",
  price_status: "TEXT",    // 完整／部分／查無
  price_note: "TEXT",
};

const missing = (x) => x == null || x === "查無";
function parseRange(s) {
  if (missing(s)) return [null, null];
  const nums = String(s).match(/\d[\d,]*/g)?.map((n) => Number(n.replace(/,/g, ""))) || [];
  return nums.length ? [nums[0], nums[nums.length - 1]] : [null, null];
}
function bandOf(lo, hi) {
  if (lo == null) return null;
  const mid = (lo + hi) / 2;
  const i = AVG_BANDS.findIndex((b) => mid <= b);
  return i < 0 ? AVG_BANDS.length + 1 : i + 1;
}

export function applyPrices(db, file) {
  const [header, ...rows] = readFirstSheet(file);
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`價格清單缺少「${name}」欄`);
    return i;
  };
  const C = Object.fromEntries(
    ["店名", "縣市", "區", "招牌菜", "價格", "人均", "人均依據", "價格來源", "來源連結", "查證日期", "狀態", "備註"].map((n) => [n, col(n)]));

  const have = new Set(db.prepare("PRAGMA table_info(shops)").all().map((c) => c.name));
  for (const [name, type] of Object.entries(COLUMNS)) {
    if (!have.has(name)) db.exec(`ALTER TABLE shops ADD COLUMN ${name} ${type}`);
  }
  db.exec("CREATE INDEX IF NOT EXISTS shops_avg_band ON shops(avg_band)");

  const ids = new Map(db.prepare("SELECT id, city, district, name FROM shops").all()
    .map((r) => [`${r.city}|${r.district}|${r.name}`, r.id]));
  const upd = db.prepare(`UPDATE shops SET ${Object.keys(COLUMNS).map((c) => `${c} = ?`).join(", ")} WHERE id = ?`);
  const unmatched = [];
  const seen = new Set();

  db.exec("BEGIN");
  db.exec(`UPDATE shops SET ${Object.keys(COLUMNS).map((c) => `${c} = NULL`).join(", ")}`);
  for (const r of rows) {
    const get = (n) => (missing(r[C[n]]) ? null : String(r[C[n]]).trim());
    if (!r[C.店名]) continue;
    const id = ids.get(`${r[C.縣市]}|${r[C.區]}|${r[C.店名]}`);
    if (!id) { unmatched.push(`${r[C.縣市]} ${r[C.區]} ${r[C.店名]}`); continue; }
    seen.add(id);
    const [lo, hi] = parseRange(r[C.人均]);
    upd.run(
      get("招牌菜"), get("價格"), get("人均"), get("人均依據"), lo, hi, bandOf(lo, hi),
      get("價格來源"), get("來源連結"), get("查證日期"), r[C.狀態] ?? null, get("備註"),
      id,
    );
  }
  db.exec("COMMIT");

  const n = (sql) => db.prepare(sql).get().n;
  console.log(`價格清單：${path.basename(file)}`);
  console.log(`  對到 ${seen.size}／${ids.size} 家；有招牌菜價格 ${n("SELECT COUNT(*) n FROM shops WHERE dish_price IS NOT NULL")}、` +
    `有人均 ${n("SELECT COUNT(*) n FROM shops WHERE avg_band IS NOT NULL")}`);
  if (unmatched.length) console.warn(`  ⚠ ${unmatched.length} 筆對不到店家：\n    ${unmatched.join("\n    ")}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || findPriceFile();
  if (!file) { console.error("找不到 *價格清單*.xlsx；請用 npm run prices -- <檔案.xlsx> 指定"); process.exit(1); }
  const db = new DatabaseSync(DB_PATH);
  applyPrices(db, path.resolve(file));
  db.close();
}
