// 在瀏覽器裡實作原本的 /api，篩選、計數、拉霸都在本機算。回傳格式與 server/api.js 相同，但 /shops 和 /slot 系列
// 的店家一開始只有篩選欄位；要顯示卡片前先用 hydrate() 載入照片、地址、菜價等內容。資料檔怎麼切見 server/site-files.js。
const cache = new Map();

function load(name) {
  if (!cache.has(name)) {
    const version = document.querySelector('meta[name="data-version"]')?.content;
    const p = fetch(`${import.meta.env.BASE_URL}data/${version}/${name}`).catch(() => { throw new Error("連線失敗，請檢查網路"); }).then((res) => {
      if (!res.ok) throw new Error(`載入資料失敗（${res.status}）`);
      // 網站更新後舊版的檔案會消失，主機改回首頁的 HTML
      if (!res.headers.get("content-type")?.includes("json")) throw new Error("網站資料剛更新過，請重新整理頁面");
      return res.json();
    });
    p.catch(() => cache.delete(name)); // 失敗的不留，下次可以重試
    cache.set(name, p);
  }
  return cache.get(name);
}

let datasetPromise = null;
function loadDataset() {
  datasetPromise ??= load("index.json").then(({ meta, featured, rows }) => ({
    meta, featured: featured.map(restore), shops: rows.map((r) => unpack(r, meta)),
  })).catch((err) => { datasetPromise = null; throw err; });
  return datasetPromise;
}

// 欄位順序同 site-files.js 的 rows
function unpack([id, area, name, cat, grating, gcount, band, meals, promo, chunk, threads], meta) {
  const { city, district } = meta.districts[area];
  return {
    id, city, district, name, category: meta.categories[cat], grating: grating || null, gcount: gcount || null,
    avgBand: band || null, meals: meta.meals.filter((_, i) => meals & (1 << i)), promo: promo ? true : null, chunk, threads: threads || null,
  };
}

// 補回資料檔省略的欄位（見 server/api.js 的 slim）
function restore(s) {
  s.foodies ??= [];
  s.meals ??= [];
  s.priceLinks ??= [];
  s.gmaps ??= "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent([s.name, s.city, s.district === "其他" ? "" : s.district].join(" ").trim());
  s.full = true;
  return s;
}

// 載入這些店的完整內容，直接補進原本的物件
export async function hydrate(shops) {
  const need = shops.filter((s) => !s.full);
  const parts = await Promise.all([...new Set(need.map((s) => s.chunk))].map((n) => load(`s/${n}.json`)));
  const byId = new Map(parts.flat().map((s) => [s.id, s]));
  for (const s of need) restore(Object.assign(s, byId.get(s.id)));
  return shops;
}

let searchReady = null;
function loadSearch(shops) {
  searchReady ??= load("search.json").then((texts) => {
    shops.forEach((s, i) => { s._s = [s.name, s.city, s.district].join("").toLowerCase() + texts[i]; });
  }).catch((err) => { searchReady = null; throw err; });
  return searchReady;
}

const str = (x) => (typeof x === "string" ? x.trim() : x == null ? "" : String(x));

function filtersFrom(params) {
  return {
    city: str(params.city),
    district: str(params.district),
    q: str(params.q),
    cat: str(params.cat),
    meal: str(params.meal),
    price: str(params.price),
    star: str(params.star),
    nothreads: str(params.nothreads),
  };
}

// 對應 server/api.js 的 buildWhere；skip 用來在算篩選數量時略過某個條件
function matcher(f, skip = []) {
  const tests = [];
  const use = (k) => f[k] && !skip.includes(k);
  if (use("city")) tests.push((s) => s.city === f.city);
  if (use("district")) tests.push((s) => s.district === f.district);
  if (use("q")) { const q = f.q.toLowerCase(); tests.push((s) => s._s.includes(q)); }
  if (use("cat")) tests.push((s) => s.category === f.cat);
  if (use("meal")) tests.push((s) => (f.meal === "none" ? !s.meals.length : s.meals.includes(f.meal)));
  if (use("price")) {
    if (f.price === "none") tests.push((s) => s.avgBand == null);
    else if (/^[1-4]$/.test(f.price)) { const b = Number(f.price); tests.push((s) => s.avgBand === b); }
  }
  if (use("star")) {
    if (f.star === "has") tests.push((s) => s.grating != null);
    else if (f.star === "45") tests.push((s) => s.grating >= 4.5);
    else if (f.star === "48") tests.push((s) => s.grating >= 4.8);
    else if (f.star === "promo") tests.push((s) => s.promo != null);
  }
  if (use("nothreads")) tests.push((s) => !s.threads);
  return (s) => tests.every((t) => t(s));
}

function countBy(list, keyOf) {
  const m = new Map();
  for (const s of list) { const k = keyOf(s); m.set(k, (m.get(k) || 0) + 1); }
  return [...m].map(([key, count]) => ({ key, count }));
}

// 一家店可屬於多個時段，所以各時段相加會超過 total
function countMeals(list, names) {
  const n = (test) => list.filter(test).length;
  return {
    total: list.length,
    items: [...names.map((key) => ({ key, count: n((s) => s.meals.includes(key)) })), { key: "none", count: n((s) => !s.meals.length) }],
  };
}

// 不重複地隨機取 n 家
function sample(list, n) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

// 縣市／區的家數扣掉只有脆推薦的店
function withoutThreads(meta, shops) {
  const hidden = shops.filter((s) => s.threads);
  const minus = (list, same) => list
    .map((x) => ({ ...x, count: x.count - hidden.filter((s) => same(s, x)).length }))
    .filter((x) => x.count > 0);
  return {
    ...meta,
    cities: minus(meta.cities, (s, c) => s.city === c.city),
    districts: minus(meta.districts, (s, d) => s.city === d.city && s.district === d.district),
  };
}

const REEL_FILES = 4;
const light = (s) => ({ id: s.id, name: s.name, img: s.img });

export async function localApi(path, params = {}) {
  const { meta, featured, shops } = await loadDataset();
  if (path === "/meta") return params.nothreads ? withoutThreads(meta, shops) : meta;
  if (path === "/featured") return featured;

  const f = filtersFrom(params);
  if (f.q) await loadSearch(shops);
  const hit = shops.filter(matcher(f));

  if (path === "/shops") {
    const list = params.sort === "rating"
      ? hit.slice().sort((a, b) => (b.grating || 0) - (a.grating || 0) || a.id - b.id)
      : hit;
    const out = { count: list.length, shops: list };
    if (params.facets) {
      // 和 server/api.js 一樣：每一排的數量套用其他排的條件，但不套用自己
      out.facets = {
        total: shops.filter(matcher(f, ["cat", "meal", "price"])).length,
        categories: countBy(shops.filter(matcher(f, ["cat"])), (s) => s.category),
        meals: countMeals(shops.filter(matcher(f, ["meal"])), meta.meals),
        prices: countBy(shops.filter(matcher(f, ["price"])), (s) => s.avgBand ?? "none"),
      };
    }
    return out;
  }

  const one = path.match(/^\/shops\/(\d+)$/);
  if (one) {
    const shop = shops.find((s) => s.id === Number(one[1]));
    if (!shop) throw new Error(`API ${path} 失敗（404）`);
    await hydrate([shop]);
    return shop;
  }

  if (path === "/slot") return { count: hit.length };

  if (path === "/slot/spin") {
    if (!hit.length) return { pick: null };
    const [pick] = sample(hit, 1);
    const [decoy] = sample(hit.filter((s) => s.id !== pick.id), 1);
    // 輪播要有照片：只從少數幾個檔案裡挑店，免得為了 24 張圖下載 24 個檔
    const near = new Set([pick, ...sample(hit, REEL_FILES)].map((s) => s.chunk));
    const reel = sample(hit.filter((s) => near.has(s.chunk)), 24);
    await hydrate([pick, ...(decoy ? [decoy] : []), ...reel]);
    return { pick, decoy: decoy ? light(decoy) : null, reel: reel.map(light) };
  }

  throw new Error(`API ${path} 失敗（404）`);
}
