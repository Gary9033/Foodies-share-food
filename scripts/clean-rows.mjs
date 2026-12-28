// 價格清單匯入前的整理：排除歇業與使用者刪除的店、合併同縣市同區同名的列、補縣市／區、統一金額寫法。
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../server/paths.js";

const blank = (x) => x == null || x === "" || x === "查無";
const EXCLUDED = path.join(ROOT, "scripts", "excluded-shops.json");

// 「1399」「358-600」「100元」→「NT$1,399」「NT$358–600」「NT$100」；其他寫法不動
export function money(s) {
  if (blank(s)) return s;
  const m = /^(?:NT\$)?\s*(\d[\d,]*)(?:\s*[-–~～]\s*(\d[\d,]*))?\s*(?:元)?(起)?$/.exec(String(s).trim());
  if (!m) return s;
  const n = (x) => Number(x.replace(/,/g, "")).toLocaleString("en-US");
  return `NT$${n(m[1])}${m[2] ? `–${n(m[2])}` : ""}${m[3] || ""}`;
}

// 查證時留給自己看的備註（Google 比對過程、為什麼留空），只留在 Excel，不顯示在網站上
const INTERNAL_NOTE = /Google|未填|未採用|無法確認|無法查證|本輪依來源|^愛食記依|見列|店名(疑似|看起來|可能)/;

const normAddr = (s) => String(s ?? "").replace(/\s/g, "").replace(/^\d{3,6}/, "").replaceAll("臺", "台");

export function cleanRows(header, rows) {
  const I = Object.fromEntries(header.map((h, i) => [h, i]));
  const has = (n) => n in I;
  const excluded = fs.existsSync(EXCLUDED) ? JSON.parse(fs.readFileSync(EXCLUDED, "utf8")).shops : {};
  const stats = { closed: 0, excluded: 0, merged: 0 };
  const out = new Map();
  const isClosed = (r) => ["狀態", "營業狀態"].some((c) => has(c) && r[I[c]] === "永久歇業");
  const filled = (r) => r.filter((x) => !blank(x)).length;

  for (const src of rows) {
    if (blank(src[I.店名])) continue;
    const r = src.slice();
    const addr = has("地點") ? normAddr(r[I.地點]) : "";
    if (blank(r[I.縣市])) r[I.縣市] = /^(..[縣市])/.exec(addr)?.[1] ?? null;
    if (blank(r[I.區]) && r[I.縣市] && addr.startsWith(r[I.縣市])) {
      r[I.區] = /^(?:(?:平鎮|前鎮|左鎮|新市)區|[^區鄉鎮市]{1,3}[區鄉鎮市])/.exec(addr.slice(r[I.縣市].length))?.[0] ?? null;
    }
    const key = [r[I.縣市], r[I.區], r[I.店名]].join("|");
    if (key in excluded) { stats.excluded++; continue; }
    if (isClosed(r)) { stats.closed++; continue; }

    for (const c of ["價格", "人均"]) r[I[c]] = money(r[I[c]]);
    // 備註裡的地址已經有自己的欄位；「想去的地點」是整理時的個人清單，不顯示
    if (!blank(r[I.備註])) {
      r[I.備註] = String(r[I.備註]).split("；").filter((p) => !(addr && normAddr(p) === addr) && !p.startsWith("來自 Google 地圖清單") && !INTERNAL_NOTE.test(p.replace(/https?:\/\/\S+/g, ""))).join("；") || null;
    }

    const old = out.get(key);
    if (!old) { out.set(key, r); continue; }
    // 同名的兩列留資料較完整的那列，不混用欄位（可能是不同地址），只合併推薦的 foodie
    stats.merged++;
    const [keep, drop] = filled(r) > filled(old) ? [r, old] : [old, r];
    if (has("foodie來源")) {
      const f = I.foodie來源;
      const all = [keep[f], drop[f]].filter((x) => !blank(x)).flatMap((x) => String(x).split(/[\s,、，]+/));
      keep[f] = [...new Set(all)].join("、") || null;
    }
    out.set(key, keep);
  }
  return { rows: [...out.values()], stats };
}
