import { useEffect, useRef, useState } from "react";
import { hydrate } from "../api.js";
import { Score, PriceLevel } from "./ShopCard.jsx";
import ShopDialog from "./ShopDialog.jsx";

const PAGE = 20;

// 菜單式的一列：只放挑店要看的，備註、來源和連結點開才看
function ShopRow({ shop: s, showPlace, onOpen }) {
  const [imgOk, setImgOk] = useState(true);
  return (
    <li>
      <button type="button" className="shop-row" aria-haspopup="dialog" onClick={() => onOpen(s)}>
        <span className="row-photo">
          {s.img && imgOk
            ? <img src={s.img} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
            : <span>{s.category}</span>}
        </span>
        <span className="row-body">
          <span className="row-name">{s.name}</span>
          <span className="row-kind">
            {showPlace && `${s.city}${s.district}　`}{s.type || s.category}
            {s.foodies.length > 1 && <b>{s.foodies.length} 位推薦</b>}
          </span>
          <Score shop={s} />
          {s.dishPrice
            ? <span className="row-dish"><span>{s.dish || "招牌"}</span><b>{s.dishPrice}</b></span>
            : <PriceLevel shop={s} />}
        </span>
      </button>
    </li>
  );
}

// 店家列表：一次一頁，換頁回到列表開頭。條件改變時由外面用 key 重設
export default function ShopList({ shops, showPlace, onDistrict }) {
  const [want, setWant] = useState(0);   // 想看的頁
  const [page, setPage] = useState(0);   // 內容已載入、正在顯示的頁
  const [, redraw] = useState(0);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [picked, setPicked] = useState(null);
  const top = useRef(null);

  useEffect(() => {
    let live = true;
    setError(null);
    hydrate(shops.slice(want * PAGE, (want + 1) * PAGE))
      .then(() => { if (live) { setPage(want); redraw((x) => x + 1); } }, (e) => live && setError(e));
    return () => { live = false; };
  }, [shops, want, retry]);

  const lastPage = useRef(0);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start" });
  }, [page]);

  const pages = Math.ceil(shops.length / PAGE);
  const shown = shops.slice(page * PAGE, (page + 1) * PAGE);
  const ready = shown.every((s) => s.full);
  const busy = want !== page && !error;
  const go = (n) => { if (!busy && n >= 0 && n < pages) setWant(n); };

  return (
    <div className="shop-list" ref={top} tabIndex={-1} aria-label="店家列表" role="group">
      {error && (
        <p className="status-msg error">{error.message} <button type="button" className="retry" onClick={() => setRetry(retry + 1)}>再試一次</button></p>
      )}
      {!ready && !error && <p className="status-msg">載入店家內容中…</p>}
      {ready && (
        <ul className="rows" aria-busy={busy}>
          {shown.map((s) => <ShopRow key={s.id} shop={s} showPlace={showPlace} onOpen={setPicked} />)}
        </ul>
      )}
      {ready && pages > 1 && (
        <nav className="pager" aria-label="店家列表分頁">
          <button type="button" disabled={page === 0} onClick={() => go(page - 1)}>上一頁</button>
          <label>
            第 <select value={want} onChange={(e) => go(Number(e.target.value))} aria-label="跳到第幾頁">
              {Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}
            </select> 頁，共 {pages} 頁
          </label>
          <button type="button" disabled={page === pages - 1} onClick={() => go(page + 1)}>下一頁</button>
        </nav>
      )}
      {picked && <ShopDialog shop={picked} onClose={() => setPicked(null)} onDistrict={onDistrict} />}
    </div>
  );
}
