// 縣市依店家數上色（對數色階，店越多紅越深）；選到的縣市加粗外框
import { geoIndex } from "../cityOrder.js";
import { useInViewOnce, reducedMotion } from "../motion.js";

export default function TaiwanMap({ regions, cityCounts, selected, onSelect }) {
  // 第一次看到地圖時，縣市沿台灣北→西→南→東繞一圈浮現
  const [ref, seen] = useInViewOnce();
  const state = reducedMotion() ? "" : seen ? " map-in" : " map-wait";
  const shapes = regions.filter((r) => r.path);
  const max = Math.max(1, ...Object.values(cityCounts));
  const level = (n) => (n ? Math.max(1, Math.ceil((Math.log(n + 1) / Math.log(max + 1)) * 5)) : 0);

  return (
    <div className={"mapbox" + state} ref={ref}>
      <svg viewBox="0 0 420 580" role="group" aria-label="台灣縣市地圖，顏色越深店越多，可點選有資料的縣市">
        {shapes.map((r) => {
          const n = cityCounts[r.name];
          const cls = `county l${level(n)}` + (n ? " has" : "") + (selected === r.name ? " sel" : "");
          return (
            <path key={r.name} d={r.path} className={cls} style={{ "--d": `${geoIndex(r.name) * 30}ms` }}
              tabIndex={n ? 0 : undefined}
              onClick={n ? () => onSelect(r.name) : undefined}
              onKeyDown={n ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(r.name); } } : undefined}>
              <title>{r.name + (n ? `（${n} 家）` : "（尚無資料）")}</title>
            </path>
          );
        })}
        {/* 選到的縣市最後再畫一次外框，才不會被鄰居蓋住 */}
        {shapes.filter((r) => r.name === selected).map((r) => <path key="sel" d={r.path} className="sel-outline" />)}
        {shapes.map((r) => (
          <text key={r.name} x={r.x} y={r.y} style={{ "--d": `${geoIndex(r.name) * 30 + 180}ms` }}
            className={"clabel" + (cityCounts[r.name] ? "" : " empty") + (selected === r.name ? " sel" : "")}>
            {r.label}
          </text>
        ))}
      </svg>
      <div className="legend" aria-hidden="true">
        <span>店少</span>
        {[1, 2, 3, 4, 5].map((l) => <i key={l} className={`sw l${l}`} />)}
        <span>店多</span>
        <i className="sw l0" /><span>尚無資料</span>
      </div>
    </div>
  );
}
