export default function TaiwanMap({ regions, cityCounts, selected, onSelect }) {
  const shapes = regions.filter((r) => r.path);
  return (
    <div className="mapbox">
      <svg viewBox="0 0 420 580" role="group" aria-label="台灣縣市地圖，可點選有資料的縣市">
        {shapes.map((r) => {
          const n = cityCounts[r.name];
          const cls = "county " + (n ? "has" : "empty") + (selected === r.name ? " sel" : "");
          return (
            <path key={r.name} d={r.path} className={cls}
              tabIndex={n ? 0 : undefined}
              onClick={n ? () => onSelect(r.name) : undefined}
              onKeyDown={n ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(r.name); } } : undefined}>
              <title>{r.name + (n ? `（${n} 筆）` : "（尚無資料）")}</title>
            </path>
          );
        })}
        {/* 標籤畫在所有縣市之後，才不會被蓋住 */}
        {shapes.map((r) => (
          <text key={r.name} x={r.x} y={r.y}
            className={"clabel" + (cityCounts[r.name] ? "" : " empty") + (selected === r.name ? " sel" : "")}>
            {r.label}
          </text>
        ))}
      </svg>
      <div className="legend">
        <span><span className="sw" style={{ background: "var(--land)" }} />有探店資料</span>
        <span><span className="sw" style={{ background: "var(--sel-fill)", boxShadow: "inset 0 0 0 1.5px var(--accent)" }} />已選縣市</span>
        <span><span className="sw" style={{ background: "var(--land-empty)" }} />尚無資料</span>
      </div>
    </div>
  );
}
