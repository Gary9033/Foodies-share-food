import { forwardRef, useEffect, useState } from "react";
import { useApi, hydrate, bandLabel } from "../api.js";
import ShopCard from "./ShopCard.jsx";
import { byGeo } from "../cityOrder.js";

function Crumbs({ view, onHome, onCity }) {
  return (
    <nav className="crumbs">
      <button onClick={onHome}>全台灣</button>
      {view.city && <>›<button onClick={onCity}>{view.city}</button></>}
      {view.district && <>›<span>{view.district}</span></>}
    </nav>
  );
}

function Chip({ selected, onClick, children, n }) {
  return (
    <button className={"chip" + (selected ? " sel-chip" : "")} onClick={onClick}>
      {children}{n != null && <span className="n">{n}</span>}
    </button>
  );
}

// 店家卡片分批顯示，要顯示的那批才載入完整內容。條件改變時用 key 重設
const PAGE = 48;
function CardList({ shops, showPlace, style }) {
  const [want, setWant] = useState(PAGE); // 想看到第幾家
  const [, redraw] = useState(0);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    hydrate(shops.slice(0, want)).then(() => live && redraw((x) => x + 1), (e) => live && setError(e));
    return () => { live = false; };
  }, [shops, want, retry]);
  // 內容已載入到第幾家：直接看店家物件，名單換掉時才不會拿舊的進度去畫還沒載入的店
  const gap = shops.slice(0, want).findIndex((s) => !s.full);
  const n = gap < 0 ? want : Math.floor(gap / PAGE) * PAGE;
  const rest = shops.length - n;
  const loading = n < want && !error;
  if (!n && loading) return <p className="status-msg">載入店家內容中…</p>;
  return (
    <div style={style}>
      {error && (
        <p className="status-msg error">{error.message} <button type="button" className="act" onClick={() => setRetry(retry + 1)}>再試一次</button></p>
      )}
      <div className="cards">{shops.slice(0, n).map((s) => <ShopCard key={s.id} shop={s} showPlace={showPlace} />)}</div>
      {n > 0 && rest > 0 && !error && (
        <button type="button" className="show-all" disabled={loading} onClick={() => setWant(n + PAGE)}>
          {loading ? "載入中…" : `再看 ${Math.min(PAGE, rest)} 家（還有 ${rest} 家）`}
        </button>
      )}
    </div>
  );
}

function Status({ state }) {
  if (state.error) return <p className="status-msg error">{state.error.message}</p>;
  if (state.loading && !state.data) return <p className="status-msg">載入中…</p>;
  return null;
}

// 首頁：搜尋＋縣市列表
function Home({ meta, onCity, nothreads }) {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 200);
    return () => clearTimeout(t);
  }, [input]);
  const res = useApi("/shops", { q, nothreads }, !q);
  const withData = new Set(meta.cities.map((c) => c.city));
  const empty = meta.regions.filter((r) => !withData.has(r.name)).map((r) => r.name).sort(byGeo());
  const geoCities = [...meta.cities].sort(byGeo((c) => c.city));

  return (
    <>
      <h2>選一個縣市</h2>
      <p className="sub">點地圖上的縣市，或直接搜尋店名、料理、地區和 foodie 帳號。數字是推薦店家數。</p>
      <input className="search" type="search" placeholder="搜尋店名、料理、地區或 @foodie" aria-label="搜尋店家"
        value={input} onChange={(e) => setInput(e.target.value)} />
      {q && (
        <div>
          <Status state={res} />
          {res.data && (
            <>
              <p className="sub">找到 {res.data.count} 家</p>
              {res.data.count > 0 && (
                <CardList key={`${q}|${nothreads}`} shops={res.data.shops} showPlace style={{ marginBottom: 20 }} />
              )}
            </>
          )}
        </div>
      )}
      <div className="group-label">有資料（{meta.cities.length}）</div>
      <div className="chips">
        {geoCities.map((c) => <Chip key={c.city} n={c.count} onClick={() => onCity(c.city)}>{c.city}</Chip>)}
      </div>
      {empty.length > 0 && (
        <>
          <div className="group-label">尚無資料</div>
          <div className="chips">{empty.map((c) => <span key={c} className="chip off">{c}</span>)}</div>
        </>
      )}
    </>
  );
}

// 縣市：列出各區
function City({ meta, city, onDistrict }) {
  const dists = meta.districts.filter((d) => d.city === city);
  const total = dists.reduce((a, d) => a + d.count, 0);
  return (
    <>
      <h2>{city}</h2>
      <p className="sub">{total} 家推薦，分布在 {dists.length} 個區。選一個區看店家。</p>
      <div className="chips">
        {dists.map((d) => <Chip key={d.district} n={d.count} onClick={() => onDistrict(d.district)}>{d.district}</Chip>)}
      </div>
    </>
  );
}

// 區：篩選＋店家卡片（篩選與數量都由資料庫算）
function District({ meta, view, setFilter, nothreads }) {
  const res = useApi("/shops", {
    city: view.city, district: view.district, cat: view.cat, meal: view.meal, price: view.price, sort: view.sort, nothreads, facets: 1,
  });
  const d = res.data;
  if (!d) return <><h2>{view.city} {view.district}</h2><Status state={res} /></>;

  const f = d.facets;
  const catCount = Object.fromEntries(f.categories.map((c) => [c.key, c.count]));
  const mealCount = Object.fromEntries(f.meals.items.map((m) => [m.key, m.count]));
  const priceCount = Object.fromEntries(f.prices.map((p) => [String(p.key), p.count]));
  const catTotal = f.categories.reduce((a, c) => a + c.count, 0);
  const priceTotal = f.prices.reduce((a, p) => a + p.count, 0);
  const filtered = view.cat || view.meal || view.price;

  return (
    <>
      <h2>{view.city} {view.district}</h2>
      <p className="sub">{f.total} 家 foodie 推薦{filtered ? `，符合篩選 ${d.count} 家` : ""}</p>
      {f.total > 0 ? (
        <div className="filters">
          <div className="group-label">料理</div>
          <div className="chips">
            <Chip selected={!view.cat} n={catTotal} onClick={() => setFilter({ cat: "" })}>全部</Chip>
            {meta.categories.filter((c) => catCount[c]).map((c) => (
              <Chip key={c} selected={view.cat === c} n={catCount[c]} onClick={() => setFilter({ cat: c })}>{c}</Chip>
            ))}
          </div>
          <div className="group-label">時段</div>
          <div className="chips">
            <Chip selected={!view.meal} n={f.meals.total} onClick={() => setFilter({ meal: "" })}>全部</Chip>
            {meta.meals.filter((m) => mealCount[m]).map((m) => (
              <Chip key={m} selected={view.meal === m} n={mealCount[m]} onClick={() => setFilter({ meal: m })}>{m}</Chip>
            ))}
            {mealCount.none > 0 && (
              <Chip selected={view.meal === "none"} n={mealCount.none} onClick={() => setFilter({ meal: "none" })}>時段不明</Chip>
            )}
          </div>
          <div className="group-label">人均</div>
          <div className="chips">
            <Chip selected={!view.price} n={priceTotal} onClick={() => setFilter({ price: "" })}>全部</Chip>
            {["1", "2", "3", "4"].filter((b) => priceCount[b]).map((b) => (
              <Chip key={b} selected={view.price === b} n={priceCount[b]} onClick={() => setFilter({ price: b })}>{bandLabel(+b)}</Chip>
            ))}
            {priceCount.none && (
              <Chip selected={view.price === "none"} n={priceCount.none} onClick={() => setFilter({ price: "none" })}>未查到</Chip>
            )}
          </div>
          <div className="group-label">排序</div>
          <div className="chips">
            <Chip selected={!view.sort} onClick={() => setFilter({ sort: "" })}>預設</Chip>
            <Chip selected={view.sort === "rating"} onClick={() => setFilter({ sort: "rating" })}>Google 評分高到低</Chip>
          </div>
        </div>
      ) : (
        <p className="sub">此區尚無資料。</p>
      )}
      {d.count > 0 ? (
        <CardList key={[view.cat, view.meal, view.price, view.sort, nothreads].join("|")} shops={d.shops} />
      ) : (
        f.total > 0 && <p className="sub">沒有符合篩選的店家。把料理、時段或人均改回「全部」，就會看到本區所有店家。</p>
      )}
    </>
  );
}

const Panel = forwardRef(function Panel({ meta, view, nothreads, toggle, onHome, onCity, onDistrict, setFilter }, ref) {
  const key = `${view.city || ""}|${view.district || ""}`;
  return (
    <main className="panel" ref={ref} aria-live="polite">
      {toggle}
      <div className="fade" key={key}>
        {view.city && <Crumbs view={view} onHome={onHome} onCity={() => onCity(view.city)} />}
        {!view.city && <Home meta={meta} onCity={onCity} nothreads={nothreads} />}
        {view.city && !view.district && <City meta={meta} city={view.city} onDistrict={onDistrict} />}
        {view.city && view.district && <District meta={meta} view={view} setFilter={setFilter} nothreads={nothreads} />}
      </div>
    </main>
  );
});

export default Panel;
