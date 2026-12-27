// 前端用的資料檔。開網站只下載 index.json，其餘等需要時才載入（讀取端在 web/src/localApi.js）：
//   data/<版本>/index.json    首頁資料＋每家店的篩選欄位
//   data/<版本>/search.json   搜尋用文字，第一次搜尋時才載入
//   data/<版本>/s/<n>.json    店家完整內容，同一區的店放在一起，看到店家時才載入
// 版本是內容的雜湊值：更新網站後，還開著舊頁面的人不會讀到對不起來的檔案。
import crypto from "node:crypto";

const CHUNK = 100;
const FEATURED = 12;

// 評論最多的高分店：Google 4.5 以上、有本站照片，依評論數取前 12 家
const pickFeatured = (shops) => shops
  .filter((s) => s.grating >= 4.5 && s.gcount && s.img?.startsWith("/images/"))
  .sort((a, b) => b.gcount - a.gcount)
  .slice(0, FEATURED);

// 回傳 { version, files: Map<相對路徑, JSON 字串> }
export function buildSiteFiles({ meta, shops }) {
  const areaKey = (s) => `${s.city}|${s.district}`;
  const areas = new Map(meta.districts.map((d, i) => [`${d.city}|${d.district}`, i]));
  const groups = new Map();
  for (const s of shops) {
    if (!groups.has(areaKey(s))) groups.set(areaKey(s), []);
    groups.get(areaKey(s)).push(s);
  }

  const files = new Map();
  const chunkOf = new Map();
  let n = 0;
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i += CHUNK) {
      const part = list.slice(i, i + CHUNK);
      part.forEach((s) => chunkOf.set(s.id, n));
      files.set(`s/${n}.json`, JSON.stringify(part.map(({ _s, ...s }) => s)));
      n++;
    }
  }

  // 每家店一列，欄位順序要和 localApi.js 的 unpack 一致
  const rows = shops.map((s) => [
    s.id, areas.get(areaKey(s)), s.name, meta.categories.indexOf(s.category), s.grating ?? 0, s.gcount ?? 0,
    s.avgBand ?? 0, (s.meals ?? []).reduce((a, m) => a | (1 << meta.meals.indexOf(m)), 0), s.promo != null ? 1 : 0, chunkOf.get(s.id),
    ...(s.threads ? [1] : []), // 只有脆推薦的店才多這一欄
  ]);
  const text = (s) => s._s ?? [s.type, s.note, s.dish, ...(s.foodies ?? [])].filter(Boolean).join("").toLowerCase();
  files.set("search.json", JSON.stringify(shops.map(text)));
  files.set("index.json", JSON.stringify({ meta, featured: pickFeatured(shops).map(({ _s, ...s }) => s), rows }));

  const hash = crypto.createHash("sha1");
  for (const [k, v] of files) hash.update(k).update(v);
  return { version: hash.digest("hex").slice(0, 10), files };
}

// 把版本寫進 index.html，前端才知道要讀哪個資料夾；順便提早開始下載索引
export function injectVersion(html, version) {
  const tags = `<meta name="data-version" content="${version}">\n    <link rel="preload" href="/data/${version}/index.json" as="fetch" crossorigin>`;
  html = html.replace(/\s*<meta name="data-version"[^>]*>\s*<link rel="preload"[^>]*>/, ""); // 重複執行時先拿掉舊的
  if (!html.includes("</head>")) throw new Error("index.html 找不到 </head>");
  return html.replace("</head>", () => `  ${tags}\n  </head>`);
}
