// 用資料庫的縣市地圖與店家數，產生 README 開頭的分布圖（淺色、深色各一張）。
//   node scripts/readme-map.mjs   → docs/map-light.svg、docs/map-dark.svg
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ROOT, DB_PATH } from "../server/paths.js";

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const regions = db.prepare("SELECT name, path FROM regions WHERE path IS NOT NULL").all();
const counts = new Map(db.prepare("SELECT city, COUNT(*) n FROM shops GROUP BY city").all().map((r) => [r.city, r.n]));
const ranked = [...counts].sort((a, b) => b[1] - a[1]);
const total = ranked.reduce((s, [, n]) => s + n, 0);
const max = ranked[0][1];

// 配色沿用網站本身（web/src/styles.css）的淺色／深色主題
const THEMES = {
  light: { bg: "#eef1ea", ink: "#1d2b24", muted: "#5d6d63", empty: "#e2e5dc", ramp: ["#f6d9c8", "#d94f26", "#8f2c12"] },
  dark: { bg: "#141a16", ink: "#eef3ec", muted: "#a7b5a9", empty: "#242c26", ramp: ["#4a2c20", "#ff7a4d", "#ffd0b8"] },
};

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
function shade(ramp, n) {
  const t = Math.log(n) / Math.log(max); // 對數：台中 346 家與台東 1 家差太多，線性會只剩兩種顏色
  return t < 0.65 ? mix(ramp[0], ramp[1], t / 0.65) : mix(ramp[1], ramp[2], (t - 0.65) / 0.35);
}

const SANS = `'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif`;
const SERIF = `'Noto Serif TC','Songti TC','PMingLiU',serif`;
const TOP = 10, ROW = 44, Y0 = 158, BAR_X = 196, BAR_W = 430;

function render(th) {
  const map = regions
    .map((r) => {
      const n = counts.get(r.name);
      return `<path d="${r.path}" fill="${n ? shade(th.ramp, n) : th.empty}"><title>${r.name} ${n || 0} 家</title></path>`;
    })
    .join("\n    ");
  const rows = ranked.slice(0, TOP).map(([city, n], i) => {
    const y = Y0 + i * ROW;
    const w = Math.max(4, (n / max) * BAR_W);
    return `<text x="80" y="${y + 9}" font-size="22" fill="${th.ink}">${city}</text>
    <rect x="${BAR_X}" y="${y - 8}" width="${w.toFixed(1)}" height="22" rx="3" fill="${shade(th.ramp, n)}"/>
    <text x="${(BAR_X + w + 12).toFixed(1)}" y="${y + 9}" font-size="20" fill="${th.muted}">${n}</text>`;
  });
  const rest = ranked.slice(TOP);
  const restN = rest.reduce((s, [, n]) => s + n, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640" font-family="${SANS}">
  <title>台灣 Foodie 美食地圖：${total.toLocaleString("en")} 家推薦店家的縣市分布</title>
  <rect width="1280" height="640" rx="18" fill="${th.bg}"/>
  <text x="80" y="96" font-family="${SERIF}" font-size="34" font-weight="900" fill="${th.ink}">${total.toLocaleString("en")} 家 foodie 推薦店家，都在哪裡</text>
  ${rows.join("\n  ")}
  <text x="80" y="${Y0 + TOP * ROW + 6}" font-size="18" fill="${th.muted}">其餘 ${rest.length} 個縣市共 ${restN} 家</text>
  <g transform="translate(790 30)" stroke="${th.bg}" stroke-width="1.2" stroke-linejoin="round">
    ${map}
  </g>
</svg>
`;
}

const out = path.join(ROOT, "docs");
fs.mkdirSync(out, { recursive: true });
for (const [name, th] of Object.entries(THEMES)) {
  fs.writeFileSync(path.join(out, `map-${name}.svg`), render(th));
  console.log(`docs/map-${name}.svg`);
}
