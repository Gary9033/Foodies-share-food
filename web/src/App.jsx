import { useRef, useState } from "react";
import { useApi } from "./api.js";
import TaiwanMap from "./components/TaiwanMap.jsx";
import Panel from "./components/Panel.jsx";
import SlotMachine from "./components/SlotMachine.jsx";
import { Lede, Stats, FoodieSection } from "./components/Content.jsx";

const HOME = { city: null, district: null, cat: "", price: "", sort: "" };

export default function App() {
  const meta = useApi("/meta");
  const [view, setView] = useState(HOME);
  const panelRef = useRef(null);

  const scrollPanel = () => {
    if (window.innerWidth <= 820) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const selectCity = (city) => { setView({ ...HOME, city }); scrollPanel(); };
  const selectDistrict = (district) => { setView((v) => ({ ...HOME, city: v.city, district })); scrollPanel(); };
  const setFilter = (patch) => setView((v) => ({ ...v, ...patch }));

  if (meta.error) return <div className="wrap"><p className="status-msg error">無法載入資料：{meta.error.message}</p></div>;
  if (!meta.data) return <div className="wrap"><p className="status-msg">載入中…</p></div>;
  const m = meta.data;
  const cityCounts = Object.fromEntries(m.cities.map((c) => [c.city, c.count]));

  return (
    <div className="wrap">
      <header>
        <h1>台灣 Foodie 美食地圖<span className="dot">。</span></h1>
        <Lede stats={m.stats} />
        <Stats stats={m.stats} />
      </header>

      <SlotMachine meta={m} />

      <div className="layout">
        <TaiwanMap regions={m.regions} cityCounts={cityCounts} selected={view.city} onSelect={selectCity} />
        <Panel ref={panelRef} meta={m} view={view}
          onHome={() => setView(HOME)} onCity={selectCity} onDistrict={selectDistrict} setFilter={setFilter} />
      </div>

      <FoodieSection foodies={m.foodies} extra={m.extraFoodies || []} />
      <footer>地圖縣市界線由公開行政區界資料簡化繪製；澎湖、金門、連江尚無資料，未畫入主島圖。</footer>
    </div>
  );
}
