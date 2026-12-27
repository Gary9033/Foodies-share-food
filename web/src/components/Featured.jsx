import { useState } from "react";
import { useApi } from "../api.js";
import { Score } from "./ShopCard.jsx";
import ShopDialog from "./ShopDialog.jsx";

// 精選卡從右邊一波滑進來：間隔越來越短（像一陣浪），第 6 張之後跟著最後一張一起到
const TILE_DELAY = [300, 370, 430, 480, 520, 550];

// 開頭的精選列：Google 4.5 以上、有照片的店，依評論數排，取前 12 家（像 OpenRice／愛食記的熱門列）
export default function Featured({ onPick }) {
  const [picked, setPicked] = useState(null);
  const res = useApi("/shops", { star: "45" });
  const list = (res.data?.shops || [])
    .filter((s) => s.img?.startsWith("/images/") && s.gcount)
    .sort((a, b) => b.gcount - a.gcount)
    .slice(0, 12);
  if (!list.length) return null;

  return (
    <section className="featured" aria-labelledby="featured-title">
      <div className="featured-head enter enter-head">
        <h2 id="featured-title">評論最多的高分店</h2>
        <p>Google 4.5 以上、評論數最多的 12 家，點一下看店家詳細資訊</p>
      </div>
      <div className="strip">
        {list.map((s, i) => (
          <button key={s.id} type="button" className="tile tile-in" style={{ animationDelay: `${TILE_DELAY[Math.min(i, TILE_DELAY.length - 1)]}ms` }} aria-haspopup="dialog" onClick={() => setPicked(s)}>
            <span className="tile-photo"><img src={s.img} alt="" loading="lazy" /></span>
            <span className="tile-body">
              <span className="tile-name">{s.name}</span>
              <span className="tile-place">{s.city} {s.district}　{s.category}</span>
              <Score shop={s} />
            </span>
          </button>
        ))}
      </div>
      {picked && <ShopDialog shop={picked} onClose={() => setPicked(null)} onDistrict={onPick} />}
    </section>
  );
}
