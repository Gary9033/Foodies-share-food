// 在瀏覽器裡實作原本的 /api：第一次呼叫時下載 data.json（整份店家資料），之後的篩選、計數、拉霸都在本機算。
// 回傳格式與 server/api.js 相同，元件不需要知道資料從哪來。
let datasetPromise = null;

// 補回 data.json 省略的欄位（見 server/api.js 的 slim）
function restore(s) {
  s.foodies ??= [];
  s.meals ??= [];
  s.priceLinks ??= [];
  s.gmaps ??= "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent([s.name, s.city, s.district === "其他" ? "" : s.district].join(" ").trim());
  s._s ??= [s.name, s.type, s.note, s.city, s.district, s.dish, ...s.foodies].filter(Boolean).join("").toLowerCase();
}

function loadDataset() {
  datasetPromise ??= fetch(import.meta.env.BASE_URL + "data.json").then((res) => {
    if (!res.ok) throw new Error(`載入資料失敗（${res.status}）`);
    return res.json();
  }).then((d) => { d.shops.forEach(restore); return d; }).catch((err) => { datasetPromise = null; throw err; });
  return datasetPromise;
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

const light = (s) => ({ id: s.id, name: s.name, img: s.img });

export async function localApi(path, params = {}) {
  const { meta, shops } = await loadDataset();
  if (path === "/meta") return meta;

  const f = filtersFrom(params);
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
    return shop;
  }

  if (path === "/slot") return { count: hit.length };

  if (path === "/slot/spin") {
    if (!hit.length) return { pick: null };
    const [pick] = sample(hit, 1);
    const [decoy] = sample(hit.filter((s) => s.id !== pick.id), 1);
    return { pick, decoy: decoy ? light(decoy) : null, reel: sample(hit, 24).map(light) };
  }

  throw new Error(`API ${path} 失敗（404）`);
}
