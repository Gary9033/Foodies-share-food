import { useApi } from "../api.js";
import { Score } from "./ShopCard.jsx";

// 開頭的精選列：Google 4.5 以上、有照片的店，依評論數排，取前 12 家（像 OpenRice／愛食記的熱門列）
export default function Featured({ onPick }) {
  const res = useApi("/shops", { star: "45" });
  const list = (res.data?.shops || [])
    .filter((s) => s.img && s.gcount)
    .sort((a, b) => b.gcount - a.gcount)
    .slice(0, 12);
  if (!list.length) return null;

  return (
    <section className="featured enter enter-featured" aria-labelledby="featured-title">
      <div className="featured-head">
        <h2 id="featured-title">評論最多的高分店</h2>
        <p>Google 4.5 以上、評論數最多的 12 家，點一下看同區其他推薦</p>
      </div>
      <div className="strip">
        {list.map((s) => (
          <button key={s.id} type="button" className="tile" onClick={() => onPick(s)}>
            <span className="tile-photo"><img src={s.img} alt="" loading="lazy" /></span>
            <span className="tile-body">
              <span className="tile-name">{s.name}</span>
              <span className="tile-place">{s.city} {s.district}　{s.category}</span>
              <Score shop={s} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
