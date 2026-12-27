import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { CATEGORY_NAMES } from "./categories.js";
import { MEAL_NAMES, mealsOf } from "./meals.js";
import { IMG_DIR } from "./paths.js";

export const SHOP_COLUMNS = `
  s.*,
  (SELECT json_group_array(handle) FROM
     (SELECT handle FROM shop_foodies sf WHERE sf.shop_id = s.id ORDER BY pos)) AS foodies_json`;

// 照片：有照片檔用本站的，沒有就用價格清單 Excel 的圖片網址
// photo_hidden：照片檔不是店家圖（廣告、菜單…），改用網路圖或不顯示
// 網路圖用 scripts/cache-web-images.py 存成 images/web/<網址 SHA-1 前 16 碼>.jpg，
// 有存就用本站的檔案（原網址會失效），沒存才直接連原網址
const WEB_DIR = path.join(IMG_DIR, "web");
const webCached = new Set(fs.existsSync(WEB_DIR) ? fs.readdirSync(WEB_DIR) : []);
const webImg = (url) => {
  const f = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16) + ".jpg";
  return webCached.has(f) ? `/images/web/${f}` : url;
};
const imgOf = (r) =>
  r.image && !r.photo_hidden ? `/images/${r.image}` : r.img_url ? webImg(r.img_url) : null;

// 資料庫欄位 → 前端用的物件（欄位名沿用原網頁）
export function toShop(r) {
  return {
    id: r.id,
    city: r.city,
    district: r.district,
    name: r.name,
    type: r.type,
    note: r.note,
    category: r.category,
    date: r.post_date,
    url: r.url,
    url2: r.url2,
    url2Label: r.url2_label,
    img: imgOf(r),
    imgSrc: (r.photo_hidden ? null : r.img_src) || r.img_url_src,
    imgNote: r.img_note,
    gmaps: r.gmaps,
    hours: r.hours,
    meals: mealsOf(r.hours),
    addr: r.addr,
    phone: r.phone,
    site: r.site,
    offerings: r.offerings,
    price: r.price,
    priceSrc: r.price_src,
    priceBand: r.price_band,
    priceBandEst: r.price_band_est,
    priceEvidence: r.price_evidence,
    dish: r.dish,
    dishPrice: r.dish_price,
    avgPrice: r.avg_price,
    avgBasis: r.avg_basis,
    avgBand: r.avg_band,
    priceSources: r.price_sources,
    priceLinks: r.price_links ? r.price_links.split(/\n+/).filter(Boolean) : [],
    priceChecked: r.price_checked,
    priceStatus: r.price_status,
    priceNote: r.price_note,
    gChecked: r.g_checked,
    grating: r.grating,
    gcount: r.gcount,
    googleStatus: r.google_status,
    gratingSrc: r.grating_src,
    promo: r.promo,
    promoSrc: r.promo_src,
    promoWhen: r.promo_when,
    promoChecked: r.promo_checked,
    threads: r.threads_only || null,
    foodies: JSON.parse(r.foodies_json),
  };
}

// 首頁需要的東西：統計、縣市、區、地圖、foodie 名單、料理分類（/api/meta 與 /data.json 共用）
export function buildMeta(db, { nothreads = false } = {}) {
  const scope = nothreads ? "WHERE threads_only IS NULL" : ""; // 只影響縣市／區的家數
  const all = (sql) => db.prepare(sql).all();
  const total = db.prepare("SELECT COUNT(*) n FROM shops").get().n;
  const cities = all(`SELECT city, COUNT(*) AS count FROM shops ${scope} GROUP BY city ORDER BY count DESC, MIN(id)`);
  const districts = all(
    `SELECT city, district, COUNT(*) AS count FROM shops ${scope} GROUP BY city, district ORDER BY city, count DESC, MIN(id)`);
  const cols = new Set(db.prepare("PRAGMA table_info(shops)").all().map((c) => c.name));
  const shown = cols.has("photo_hidden") ? "(image IS NOT NULL AND photo_hidden IS NULL) OR img_url IS NOT NULL" : "image IS NOT NULL";
  const counts = db.prepare(`SELECT
      SUM(${shown})               AS withImage,
      SUM(g_checked IS NOT NULL)  AS gChecked,
      SUM(grating IS NOT NULL)    AS withRating,
      SUM(avg_band IS NOT NULL)   AS withAvgPrice,
      SUM(dish_price IS NOT NULL) AS withDishPrice,
      SUM(promo IS NOT NULL)      AS withPromo,
      SUM(threads_only IS NOT NULL) AS threadsOnly
    FROM shops`).get();
  // 由實際價格清單（Excel）新增的店；舊資料庫沒有 from_excel 欄位時算 0
  const hasFromExcel = db.prepare("PRAGMA table_info(shops)").all().some((c) => c.name === "from_excel");
  counts.fromExcel = hasFromExcel ? db.prepare("SELECT COUNT(*) n FROM shops WHERE from_excel = 1").get().n : 0;
  return {
    stats: { total, cities: cities.length, ...counts },
    cities,
    districts,
    regions: all("SELECT name, path, label, label_x AS x, label_y AS y FROM regions"),
    foodies: all("SELECT handle, rank, fans, note FROM foodies ORDER BY rank"),
    // 店家有、但不在 foodie 名單裡的（由價格清單新增的店帶進來，沒有核實過的追蹤數）
    extraFoodies: all(`SELECT sf.handle, COUNT(*) AS count FROM shop_foodies sf
      WHERE sf.handle NOT IN (SELECT handle FROM foodies) GROUP BY sf.handle ORDER BY count DESC, sf.handle`),
    categories: CATEGORY_NAMES,
    meals: MEAL_NAMES,
  };
}

// 整份資料一次給前端（靜態版的 data.json）：首頁資料 + 全部店家，店家附搜尋用文字 _s
// Cloudflare 單一檔案上限 25 MiB，所以空欄位和前端能自己補回的內容都不放（見 web/src/localApi.js 的 restore）
const GMAPS_SEARCH = "https://www.google.com/maps/search/";
function slim(s) {
  if (s.imgSrc === s.gmaps) s.imgSrc = null;
  if (s.gmaps?.startsWith(GMAPS_SEARCH)) s.gmaps = null;
  s.priceLinks = s.priceLinks.filter((u) => u !== s.url && u !== s.gmaps);
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)));
}

export function buildDataset(db) {
  const shops = db.prepare(`SELECT ${SHOP_COLUMNS} FROM shops s ORDER BY s.id`).all()
    .map((r) => slim({ ...toShop(r), _s: r.from_excel ? null : r.search_text || "" }));
  return { meta: buildMeta(db), shops };
}

const str = (x) => (typeof x === "string" ? x.trim() : "");

// 把查詢參數轉成 WHERE；skip 用來在算篩選數量時略過某個條件
function buildWhere(f, skip = []) {
  const c = [];
  const p = [];
  const use = (k) => f[k] && !skip.includes(k);
  if (use("city")) { c.push("s.city = ?"); p.push(f.city); }
  if (use("district")) { c.push("s.district = ?"); p.push(f.district); }
  if (use("q")) { c.push("instr(s.search_text, ?) > 0"); p.push(f.q.toLowerCase()); }
  if (use("cat")) { c.push("s.category = ?"); p.push(f.cat); }
  if (use("meal")) { c.push("has_meal(s.hours, ?) = 1"); p.push(f.meal); }
  if (use("price")) {
    // 依 Excel 實際人均分級（見 scripts/prices.mjs 的 AVG_BANDS）
    if (f.price === "none") c.push("s.avg_band IS NULL");
    else if (/^[1-4]$/.test(f.price)) { c.push("s.avg_band = ?"); p.push(Number(f.price)); }
  }
  if (use("star")) {
    if (f.star === "has") c.push("s.grating IS NOT NULL");
    else if (f.star === "45") c.push("s.grating >= 4.5");
    else if (f.star === "48") c.push("s.grating >= 4.8");
    else if (f.star === "promo") c.push("s.promo IS NOT NULL");
  }
  if (use("nothreads")) c.push("s.threads_only IS NULL");
  return { sql: c.length ? "WHERE " + c.join(" AND ") : "", params: p };
}

// 一家店可屬於多個時段，所以各時段相加會超過 total
function countMeals(lists) {
  const n = (test) => lists.filter(test).length;
  return {
    total: lists.length,
    items: [...MEAL_NAMES.map((key) => ({ key, count: n((m) => m.includes(key)) })), { key: "none", count: n((m) => !m.length) }],
  };
}

function filtersFrom(query) {
  return {
    city: str(query.city),
    district: str(query.district),
    q: str(query.q),
    cat: str(query.cat),
    meal: str(query.meal),
    price: str(query.price),
    star: str(query.star),
    nothreads: str(query.nothreads),
  };
}

export function createApi(db) {
  // 用餐時段由營業時間推算；meal=none 是時段不明的店
  db.function("has_meal", { deterministic: true }, (hours, meal) => {
    const meals = mealsOf(hours);
    return (meal === "none" ? !meals.length : meals.includes(meal)) ? 1 : 0;
  });
  const router = express.Router();
  const all = (sql, params = []) => db.prepare(sql).all(...params);
  const get = (sql, params = []) => db.prepare(sql).get(...params);

  // 一次載入首頁需要的東西：統計、縣市、區、地圖、foodie 名單
  router.get("/meta", (req, res) => res.json(buildMeta(db, { nothreads: !!str(req.query.nothreads) })));

  // 店家列表：?city=&district=&q=&cat=&meal=&price=&star=&nothreads=1&sort=rating&facets=1
  router.get("/shops", (req, res) => {
    const f = filtersFrom(req.query);
    const w = buildWhere(f);
    const order = req.query.sort === "rating" ? "COALESCE(s.grating, 0) DESC, s.id" : "s.id";
    const shops = all(`SELECT ${SHOP_COLUMNS} FROM shops s ${w.sql} ORDER BY ${order}`, w.params).map(toShop);
    const out = { count: shops.length, shops };

    if (req.query.facets) {
      // 和原網頁一樣：每一排的數量套用其他排的條件，但不套用自己
      const scope = buildWhere(f, ["cat", "meal", "price"]);
      const byCat = buildWhere(f, ["cat"]);
      const byMeal = buildWhere(f, ["meal"]);
      const byPrice = buildWhere(f, ["price"]);
      out.facets = {
        total: get(`SELECT COUNT(*) n FROM shops s ${scope.sql}`, scope.params).n,
        categories: all(`SELECT s.category AS key, COUNT(*) AS count FROM shops s ${byCat.sql} GROUP BY s.category`, byCat.params),
        meals: countMeals(all(`SELECT s.hours FROM shops s ${byMeal.sql}`, byMeal.params).map((r) => mealsOf(r.hours))),
        prices: all(`SELECT COALESCE(s.avg_band, 'none') AS key, COUNT(*) AS count FROM shops s ${byPrice.sql}
                     GROUP BY COALESCE(s.avg_band, 'none')`, byPrice.params),
      };
    }
    res.json(out);
  });

  router.get("/shops/:id", (req, res) => {
    const row = get(`SELECT ${SHOP_COLUMNS} FROM shops s WHERE s.id = ?`, [Number(req.params.id)]);
    if (!row) return res.status(404).json({ error: "not found" });
    res.json(toShop(row));
  });

  // 拉霸機：符合條件的店數
  router.get("/slot", (req, res) => {
    const w = buildWhere(filtersFrom(req.query));
    res.json({ count: get(`SELECT COUNT(*) n FROM shops s ${w.sql}`, w.params).n });
  });

  // 拉霸機：抽一家（必中），附一家「差一點」用的別家，和轉動時輪播用的店
  router.get("/slot/spin", (req, res) => {
    const w = buildWhere(filtersFrom(req.query));
    const pickRow = get(`SELECT ${SHOP_COLUMNS} FROM shops s ${w.sql} ORDER BY RANDOM() LIMIT 1`, w.params);
    if (!pickRow) return res.json({ pick: null });
    const notPick = w.sql ? `${w.sql} AND s.id <> ?` : "WHERE s.id <> ?";
    const light = (r) => ({ id: r.id, name: r.name, img: imgOf(r) });
    const decoy = get(`SELECT s.id, s.name, s.image, s.img_url, s.photo_hidden FROM shops s ${notPick} ORDER BY RANDOM() LIMIT 1`, [...w.params, pickRow.id]);
    const reel = all(`SELECT s.id, s.name, s.image, s.img_url, s.photo_hidden FROM shops s ${w.sql} ORDER BY RANDOM() LIMIT 24`, w.params);
    res.json({ pick: toShop(pickRow), decoy: decoy ? light(decoy) : null, reel: reel.map(light) });
  });

  return router;
}
