import { useEffect, useRef, useState } from "react";
import { useApi } from "./api.js";
import TaiwanMap from "./components/TaiwanMap.jsx";
import Panel from "./components/Panel.jsx";
import SlotMachine from "./components/SlotMachine.jsx";
import Featured from "./components/Featured.jsx";
import ThreadsToggle from "./components/ThreadsToggle.jsx";
import { Lede, Stats, FoodieSection } from "./components/Content.jsx";
import { useCountUp } from "./motion.js";

// 開頭大標：每行從遮罩後面滑上來，foodie 人數從 0 跑上去
function HeroTitle({ count }) {
  const n = useCountUp(count);
  return (
    <h1 className="hero-title" aria-label={`今天吃什麼？${count} 位 foodie 幫你挑好了`}>
      <span className="line" aria-hidden="true"><span>今天吃什麼？</span></span>
      <span className="line" aria-hidden="true"><span><span className="count" style={{ minWidth: `${String(count).length}ch` }}>{n}</span> 位 foodie 幫你挑好了</span></span>
    </h1>
  );
}

const HOME = { city: null, district: null, cat: "", meal: "", price: "", sort: "" };

// 網址記住目前的縣市／區／篩選，方便分享（?city=台北市&district=大安區）
function viewFromUrl() {
  const p = new URLSearchParams(location.search);
  const city = p.get("city");
  return { ...HOME, city, district: city ? p.get("district") : null,
    cat: p.get("cat") || "", meal: p.get("meal") || "", price: p.get("price") || "", sort: p.get("sort") || "" };
}
function viewToUrl(v, noThreads) {
  const p = new URLSearchParams();
  for (const k of ["city", "district", "cat", "meal", "price", "sort"]) if (v[k]) p.set(k, v[k]);
  if (noThreads) p.set("nothreads", "1");
  const qs = p.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

export default function App() {
  // 「取消脆上推薦」：換縣市、換區都保留，地圖、列表、搜尋和拉霸機共用
  const [noThreads, setNoThreads] = useState(() => new URLSearchParams(location.search).get("nothreads") === "1");
  const nothreads = noThreads ? "1" : "";
  const meta = useApi("/meta", { nothreads });
  const [view, setView] = useState(viewFromUrl);
  const panelRef = useRef(null);
  useEffect(() => viewToUrl(view, noThreads), [view, noThreads]);

  const scrollPanel = (always) => {
    if (always || window.innerWidth <= 820) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const selectCity = (city) => { setView({ ...HOME, city }); scrollPanel(); };
  const selectDistrict = (district) => { setView((v) => ({ ...HOME, city: v.city, district })); scrollPanel(); };
  const pickShop = (s) => { setView({ ...HOME, city: s.city, district: s.district }); scrollPanel(true); };
  const setFilter = (patch) => setView((v) => ({ ...v, ...patch }));

  if (meta.error) return <div className="wrap"><p className="status-msg error">無法載入資料：{meta.error.message}。重新整理頁面再試一次。</p></div>;
  if (!meta.data) return <div className="wrap"><p className="status-msg">載入店家資料中…</p></div>;
  const m = meta.data;
  const toggle = <ThreadsToggle checked={noThreads} onChange={setNoThreads} count={m.stats.threadsOnly} />;
  const cityCounts = Object.fromEntries(m.cities.map((c) => [c.city, c.count]));

  return (
    <>
      <header className="hero">
        <div className="wrap hero-inner">
          <p className="brand">台灣 Foodie 美食地圖</p>
          <HeroTitle count={m.foodies.length} />
          <p className="hero-sub enter enter-sub">
            IG 美食帳號自費探店推薦的 {m.stats.total.toLocaleString()} 家店，分布在 {m.stats.cities} 個縣市。
            依地區、料理、人均和 Google 評分找店，或讓拉霸機替你決定。
          </p>
          <nav className="hero-actions enter enter-cta" aria-label="快速前往">
            <a className="btn" href="#find">用地圖找店</a>
            <a className="btn ghost" href="#slot">拉霸決定</a>
          </nav>
        </div>
      </header>

      <div className="wrap">
        <Featured onPick={pickShop} />

        <section id="find" className="find" aria-label="依地區找店">
          <TaiwanMap regions={m.regions} cityCounts={cityCounts} selected={view.city} onSelect={selectCity} />
          <Panel ref={panelRef} meta={m} view={view} nothreads={nothreads} toggle={toggle}
            onHome={() => setView(HOME)} onCity={selectCity} onDistrict={selectDistrict} setFilter={setFilter} />
        </section>

        <SlotMachine meta={m} nothreads={nothreads} toggle={toggle} />

        <FoodieSection foodies={m.foodies} extra={m.extraFoodies || []} />

        <details className="about">
          <summary>資料怎麼來的</summary>
          <Lede stats={m.stats} />
          <Stats stats={m.stats} />
        </details>
        <footer>地圖縣市界線由公開行政區界資料簡化繪製；澎湖、金門、連江未畫入主島圖，有店家的離島可從縣市列表點選。星數與價格會變動，出發前請以 Google Maps 和店家公告為準。</footer>
      </div>
    </>
  );
}
