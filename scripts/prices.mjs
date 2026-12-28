// 把「實際價格清單」Excel 寫進 data/food.db 的 shops（招牌菜價格、人均…）。
//
//   npm run prices                    讀專案根目錄最新的 *價格清單*.xlsx
//   npm run prices -- <檔案.xlsx>      指定檔案
//
// npm run import 重建資料庫後也會自動套用。以「縣市＋區＋店名」對到店家；
// Excel 有、原資料沒有的店會新增成店家（標記 from_excel=1，沒有照片與 Google 地圖資料）。
// 每次執行都會先刪掉上次從 Excel 新增的店再重建，所以可以重複執行。
// 原資料有、Excel 已拿掉的店（重複合併、排除）會從資料庫移除；要還原請跑 npm run fetch-data -- --force。
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { ROOT, DB_PATH } from "../server/paths.js";
import { categoryOf } from "../server/categories.js";
import { cleanRows } from "./clean-rows.mjs";

// 人均分級（和原本 $～$$$$ 的級距相同）
export const AVG_BANDS = [200, 600, 1500];

export function findPriceFile(dir = ROOT) {
  const files = fs.readdirSync(dir).filter((f) => /價格清單.*\.xlsx$/i.test(f) && !f.startsWith("~$"));
  if (!files.length) return null;
  // 依檔名裡的日期挑最新的（git clone 後檔案修改時間不可靠），沒有日期才看修改時間
  const date = (f) => /(\d{4}-\d{2}-\d{2})/.exec(f)?.[1] || "";
  const mtime = (f) => fs.statSync(path.join(dir, f)).mtimeMs;
  files.sort((a, b) => date(b).localeCompare(date(a)) || mtime(b) - mtime(a));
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

// 回傳工作表的列（陣列的陣列，空格為 null）；name 省略時讀第一張，找不到指定名稱回傳 null
function readSheet(file, name) {
  const zip = readZip(fs.readFileSync(file));
  let sheetPath = "xl/worksheets/sheet1.xml";
  if (name) {
    const wb = zip.get("xl/workbook.xml")();
    const rid = [...wb.matchAll(/<sheet\s[^>]*>/g)].map((m) => m[0])
      .find((t) => unxml(/name="([^"]*)"/.exec(t)?.[1] || "") === name)?.match(/r:id="([^"]+)"/)?.[1];
    if (!rid) return null;
    const rels = zip.get("xl/_rels/workbook.xml.rels")();
    const target = [...rels.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0])
      .find((t) => t.includes(`Id="${rid}"`))?.match(/Target="([^"]+)"/)?.[1];
    if (!target) return null;
    sheetPath = target.startsWith("/") ? target.slice(1) : "xl/" + target;
  }
  const shared = zip.has("xl/sharedStrings.xml")
    ? [...zip.get("xl/sharedStrings.xml")().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
    : [];
  const sheet = zip.get(sheetPath);
  if (!sheet) throw new Error(`xlsx 裡找不到工作表 ${sheetPath}`);
  const rows = [];
  for (const [, rowXml] of sheet().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attrs, inner] of rowXml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /r="([A-Z]+)\d+"/.exec(attrs)[1].split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = /t="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner || "")?.[1];
      row[col] = t === "inlineStr" ? texts(inner || "") :t === "s" ? shared[Number(v)] : v != null ? unxml(v) : null;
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
  img_url: "TEXT",         // Excel「圖片網址」：沒有照片檔的店用這張網路圖
  img_url_src: "TEXT",     // Excel「圖片來源連結」
  photo_hidden: "INTEGER", // 1 = 照片檔不是店家圖（scripts/photo-overrides.json），不顯示
  from_excel: "INTEGER",   // 1 = 由價格清單新增的店
};

const missing = (x) => x == null || x === "查無";
function parseRange(s) {
  if (missing(s)) return [null, null];
  // 先去掉「+10%」這類服務費，免得 10 被當成金額
  const nums = String(s).replace(/\d+(\.\d+)?\s*%/g, "").match(/\d[\d,]*/g)?.map((n) => Number(n.replace(/,/g, ""))) || [];
  return nums.length ? [nums[0], nums[nums.length - 1]] : [null, null];
}
function bandOf(lo, hi) {
  if (lo == null) return null;
  const mid = (lo + hi) / 2;
  const i = AVG_BANDS.findIndex((b) => mid <= b);
  return i < 0 ? AVG_BANDS.length + 1 : i + 1;
}

export function applyPrices(db, file) {
  const [header, ...rawRows] = readSheet(file);
  const { rows, stats: cleaned } = cleanRows(header, rawRows);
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

  // 先移除上次從 Excel 新增的店，下面再依目前的 Excel 重建
  db.exec("BEGIN");
  db.exec("DELETE FROM shop_foodies WHERE shop_id IN (SELECT id FROM shops WHERE from_excel = 1)");
  db.exec("DELETE FROM shops WHERE from_excel = 1");
  db.exec("COMMIT");

  const ids = new Map(db.prepare("SELECT id, city, district, name FROM shops").all()
    .map((r) => [`${r.city}|${r.district}|${r.name}`, r.id]));
  // 每次重設的欄位；photo_hidden 由照片修正清單另外設定，不在逐列更新裡
  const PRICE_COLS = Object.keys(COLUMNS).filter((c) => c !== "from_excel");
  const ROW_COLS = PRICE_COLS.filter((c) => c !== "photo_hidden");
  const upd = db.prepare(`UPDATE shops SET ${ROW_COLS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`);
  const ins = db.prepare(`INSERT INTO shops (id, city, district, name, type, note, category, url, gmaps, grating, gcount,
    promo, search_text, from_excel) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
  const insSF = db.prepare("INSERT OR IGNORE INTO shop_foodies VALUES (?,?,?)");
  const opt = (n) => header.indexOf(n); // 選用欄位，沒有就是 -1
  const O = { 圖片: opt("圖片網址"), 圖片來源: opt("圖片來源連結"), 料理: opt("料理"), foodie: opt("foodie來源"), 星數: opt("Google星數"), 評論數: opt("Google評論數"), 五星: opt("五星/打卡送"),
    地點: opt("地點"), 地圖: opt("Google地圖連結"), 貼文: opt("貼文連結"), 貼文日期: opt("最新貼文日期") };
  const extra = db.prepare(`UPDATE shops SET addr = COALESCE(addr, ?),
    grating = COALESCE(grating, ?), gcount = COALESCE(gcount, ?), google_status =
    CASE WHEN ? THEN '暫時關閉' WHEN google_status = '暫時關閉' THEN NULL ELSE google_status END WHERE id = ?`);
  let nextId = (db.prepare("SELECT MAX(id) m FROM shops").get().m || 0) + 1;
  const added = [];
  const unmatched = [];
  const seen = new Set();
  const handlesOf = (r) => (O.foodie < 0 || missing(r[O.foodie]) ? [] : String(r[O.foodie]).split(/[\s,、，]+/).filter((h) => h.startsWith("@")));
  const numAt = (r, i) => (i < 0 || missing(r[i]) || isNaN(Number(r[i])) ? null : Number(r[i]));
  const removed = dropMissing();

  db.exec("BEGIN");
  db.exec(`UPDATE shops SET ${PRICE_COLS.map((c) => `${c} = NULL`).join(", ")}`);
  for (const r of rows) {
    const get = (n) => (missing(r[C[n]]) ? null : String(r[C[n]]).trim());
    const url = (i) => (i >= 0 && /^https?:\/\//.test(String(r[i] ?? "").trim()) ? String(r[i]).trim() : null);
    if (!r[C.店名]) continue;
    let id = ids.get(`${r[C.縣市]}|${r[C.區]}|${r[C.店名]}`);
    if (!id) {
      if (!r[C.縣市]) { unmatched.push(`（缺縣市） ${r[C.店名]}`); continue; }
      id = addShop(r);
      ids.set(`${r[C.縣市]}|${r[C.區]}|${r[C.店名]}`, id);
      added.push(id);
    } else if (!seen.has(id)) {
      syncFoodies(id, handlesOf(r));
    }
    seen.add(id);
    const [lo, hi] = parseRange(r[C.人均]);
    upd.run(
      get("招牌菜"), get("價格"), get("人均"), get("人均依據"), lo, hi, bandOf(lo, hi),
      get("價格來源"), get("來源連結"), get("查證日期"), r[C.狀態] ?? null, get("備註"),
      url(O.圖片), url(O.圖片來源),
      id,
    );
    extra.run(O.地點 >= 0 && !missing(r[O.地點]) ? String(r[O.地點]).trim() : null,
      numAt(r, O.星數), numAt(r, O.評論數), r[C.狀態] === "暫時關閉" ? 1 : 0, id);
  }
  db.exec("COMMIT");

  // 原資料有、Excel 沒有的店：只是加註別名（「A」→「A（B）」）就改名保留照片，其餘移除
  function dropMissing() {
    const keyOf = (r) => `${r[C.縣市]}|${r[C.區]}|${r[C.店名]}`;
    const inExcel = new Set(rows.filter((r) => r[C.店名]).map(keyOf));
    const gone = [...ids].filter(([k]) => !inExcel.has(k));
    if (gone.length > ids.size * 0.1) {
      console.warn(`  ⚠ 清單少了 ${gone.length} 家原有的店，超過一成，可能不是完整清單，這次不移除任何店`);
      return [];
    }
    const out = [];
    db.exec("BEGIN");
    for (const [k, id] of gone) {
      const alias = [...inExcel].filter((x) => x.startsWith(k + "（") && !ids.has(x));
      ids.delete(k);
      if (alias.length === 1) {
        const name = alias[0].split("|").slice(2).join("|");
        db.prepare("UPDATE shops SET name = ?, search_text = search_text || ? WHERE id = ?").run(name, name.toLowerCase(), id);
        ids.set(alias[0], id);
        continue;
      }
      db.prepare("DELETE FROM shop_foodies WHERE shop_id = ?").run(id);
      db.prepare("DELETE FROM shops WHERE id = ?").run(id);
      out.push(k.replaceAll("|", " "));
    }
    db.exec("COMMIT");
    return out;
  }

  // 既有店家的推薦 foodie 以 Excel 為準（合併店家後會多人推薦）
  function syncFoodies(id, handles) {
    if (!handles.length) return;
    const old = db.prepare("SELECT handle FROM shop_foodies WHERE shop_id = ?").all(id).map((x) => x.handle);
    const fresh = handles.filter((h) => !old.includes(h));
    if (!fresh.length && old.every((h) => handles.includes(h))) return;
    db.prepare("DELETE FROM shop_foodies WHERE shop_id = ?").run(id);
    handles.forEach((h, pos) => insSF.run(id, h, pos));
    if (fresh.length) db.prepare("UPDATE shops SET search_text = search_text || ? WHERE id = ?").run(fresh.join("").toLowerCase(), id);
  }

  // Excel 有、原資料沒有的店：用 Excel 的欄位建一筆店家
  function addShop(r) {
    const cell = (i) => (i == null || i < 0 || missing(r[i]) ? null : String(r[i]).trim());
    const id = nextId++;
    const name = String(r[C.店名]).trim();
    const city = String(r[C.縣市]).trim();
    const district = cell(C.區) || "其他";
    const type = cell(O.料理);
    const rawNote = cell(C.備註) || "";
    const post = /\s*貼文[:：]\s*(https?:\/\/\S+)/.exec(rawNote);
    const note = (post ? rawNote.replace(post[0], "") : rawNote).trim() || null;
    const handles = handlesOf(r);
    const num = (x) => (x == null || isNaN(Number(x)) ? null : Number(x));
    const search = [name, type, note, city, district, cell(C.招牌菜), ...handles].filter(Boolean).join("").toLowerCase();
    // 清單沒有 Google 地圖連結時，給一個用店名＋地區搜尋的 Google Maps 連結
    const link = (i) => (/^https?:\/\//.test(cell(i) || "") ? cell(i) : null);
    const gmaps = link(O.地圖) || "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent([name, city, district === "其他" ? "" : district].join(" ").trim());
    ins.run(id, city, district, name, type, note, categoryOf(name, type), post?.[1] || link(O.貼文), gmaps,
      num(cell(O.星數)), num(cell(O.評論數)), cell(O.五星), search);
    const day = /^\d{4}-\d{2}-\d{2}/.exec(cell(O.貼文日期) || "")?.[0];
    if (day) db.prepare("UPDATE shops SET post_date = ? WHERE id = ?").run(day, id);
    handles.forEach((h, pos) => insSF.run(id, h, pos));
    return id;
  }

  const photoFix = applyPhotoOverrides(db);
  const foodieCount = applyFoodies(db, file);

  const n = (sql) => db.prepare(sql).get().n;
  console.log(`價格清單：${path.basename(file)}`);
  console.log(`  整理：排除永久歇業 ${cleaned.closed} 列、使用者刪除 ${cleaned.excluded} 列，合併同名 ${cleaned.merged} 列`);
  if (foodieCount) console.log(`  foodie名單：${foodieCount} 位（依追蹤數排名）`);
  if (added.length) console.log(`  新增 ${added.length} 家（Excel 有、原資料沒有）`);
  if (photoFix.hidden || photoFix.replaced) console.log(`  照片修正：撤掉 ${photoFix.hidden} 張非店家圖，另有 ${photoFix.replaced} 家補上網路圖`);
  if (photoFix.missing.length) console.warn(`  ⚠ 照片修正清單裡 ${photoFix.missing.length} 個照片檔找不到店家：${photoFix.missing.join("、")}`);
  if (removed.length) console.log(`  移除 ${removed.length} 家（Excel 已合併或排除）：${removed.join("、")}`);
  const ext = n("SELECT COUNT(*) n FROM shops WHERE image IS NULL AND img_url IS NOT NULL");
  if (ext) console.log(`  ${ext} 家沒有照片檔，改用 Excel 的圖片網址`);
  console.log(`  共 ${n("SELECT COUNT(*) n FROM shops")} 家；有招牌菜價格 ${n("SELECT COUNT(*) n FROM shops WHERE dish_price IS NOT NULL")}、` +
    `有人均 ${n("SELECT COUNT(*) n FROM shops WHERE avg_band IS NOT NULL")}`);
  if (unmatched.length) console.warn(`  ⚠ ${unmatched.length} 筆對不到店家：\n    ${unmatched.join("\n    ")}`);
}

// scripts/photo-overrides.json：hidden 是不顯示的照片檔（廣告、菜單…），replace 是改用的網路圖
const PHOTO_OVERRIDES = path.join(ROOT, "scripts", "photo-overrides.json");
function applyPhotoOverrides(db) {
  const out = { hidden: 0, replaced: 0, missing: [] };
  if (!fs.existsSync(PHOTO_OVERRIDES)) return out;
  const { hidden = {}, replace = {} } = JSON.parse(fs.readFileSync(PHOTO_OVERRIDES, "utf8"));
  // 鍵是照片檔名（28.jpg）或「縣市|區|店名」（沒有照片檔、用 Excel 圖片網址的店）
  const where = (key) => (key.includes("|") ? ["city = ? AND district = ? AND name = ?", key.split("|")] : ["image = ?", [key]]);
  db.exec("BEGIN");
  // replace 也可以單獨用：原本就沒有照片的店直接補網路圖
  for (const key of new Set([...Object.keys(hidden), ...Object.keys(replace)])) {
    const [w, args] = where(key);
    const r = replace[key];
    const res = db.prepare(`UPDATE shops SET photo_hidden = 1, img_url = ?, img_url_src = ? WHERE ${w}`)
      .run(r?.url || null, r?.url ? r.src || null : null, ...args);
    if (!res.changes) { out.missing.push(key); continue; }
    if (key in hidden) out.hidden++;
    if (r?.url) out.replaced++;
  }
  db.exec("COMMIT");
  return out;
}

// 「foodie名單」工作表（帳號、追蹤數、備註）：有的話整份取代 foodies 表，依追蹤數排名
function applyFoodies(db, file) {
  const sheet = readSheet(file, "foodie名單");
  if (!sheet) return 0;
  const [header, ...rows] = sheet;
  const idx = (n) => { const i = header.indexOf(n); if (i < 0) throw new Error(`foodie名單缺少「${n}」欄`); return i; };
  const [H, F, N] = [idx("帳號"), idx("追蹤數"), header.indexOf("備註")];
  const list = rows
    .filter((r) => r[H] && String(r[H]).trim().startsWith("@"))
    .map((r) => ({ handle: String(r[H]).trim(), fans: Number(String(r[F] ?? "").replace(/,/g, "")) || 0, note: N >= 0 ? r[N] : null }))
    .sort((a, b) => b.fans - a.fans);
  const dup = list.find((f, i) => list.findIndex((g) => g.handle === f.handle) !== i);
  if (dup) throw new Error(`foodie名單裡 ${dup.handle} 重複`);
  db.exec("BEGIN");
  db.exec("DELETE FROM foodies");
  const ins = db.prepare("INSERT INTO foodies VALUES (?,?,?,?)");
  list.forEach((f, i) => ins.run(f.handle, i + 1, f.fans, f.note ?? null));
  db.exec("COMMIT");
  return list.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || findPriceFile();
  if (!file) { console.error("找不到 *價格清單*.xlsx；請用 npm run prices -- <檔案.xlsx> 指定"); process.exit(1); }
  const db = new DatabaseSync(DB_PATH);
  applyPrices(db, path.resolve(file));
  db.close();
}
