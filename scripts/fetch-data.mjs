// 下載打包好的資料（food.db + images/）並解壓到 data/。
//
//   npm run fetch-data                 從 GitHub Release 下載最新的 food-data.zip
//   npm run fetch-data -- <網址或檔案>   指定其他下載網址，或本機已下載的 zip
//   npm run fetch-data -- --force      data/ 已有資料時仍重新下載覆蓋
//
// 也可用環境變數 DATA_URL 指定下載網址。只用 Node 內建模組，不需外部套件。
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DATA_DIR, DB_PATH } from "../server/paths.js";

const DEFAULT_URL =
  "https://github.com/Gary9033/Foodies-share-food/releases/latest/download/food-data.zip";

const args = process.argv.slice(2);
const force = args.includes("--force");
const src = args.find((a) => !a.startsWith("--")) || process.env.DATA_URL || DEFAULT_URL;

if (fs.existsSync(DB_PATH) && !force) {
  console.log(`已有 ${DB_PATH}，略過下載（要重新下載請加 --force）`);
  process.exit(0);
}

async function load(src) {
  if (!/^https?:\/\//i.test(src)) return fs.readFileSync(src);
  console.log(`下載 ${src}`);
  const res = await fetch(src);
  if (!res.ok) throw new Error(`下載失敗：HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 0;
  const chunks = [];
  let got = 0, lastPct = -1;
  for await (const chunk of res.body) {
    chunks.push(chunk);
    got += chunk.length;
    const pct = total ? Math.floor((got / total) * 100) : -1;
    if (pct >= 0 && pct % 10 === 0 && pct !== lastPct) {
      lastPct = pct;
      console.log(`  ${pct}%（${(got / 1048576).toFixed(1)} MB）`);
    }
  }
  return Buffer.concat(chunks);
}

function unzipTo(buf, outDir) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("不是完整的 zip（下載可能中斷了）");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const root = path.resolve(outDir);
  let files = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip 中央目錄格式錯誤");
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen).replace(/\\/g, "/");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    const dest = path.resolve(root, name);
    if (!dest.startsWith(root + path.sep)) throw new Error(`zip 內路徑不合法：${name}`);
    const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const data = buf.subarray(start, start + csize);
    let out;
    if (method === 8) out = zlib.inflateRawSync(data);
    else if (method === 0) out = data;
    else throw new Error(`不支援的壓縮方式 ${method}（${name}）`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, out);
    files++;
  }
  return files;
}

const buf = await load(src);
fs.mkdirSync(DATA_DIR, { recursive: true });
const n = unzipTo(buf, DATA_DIR);
if (!fs.existsSync(DB_PATH)) throw new Error("zip 裡沒有 food.db，請確認下載的是 food-data.zip");
console.log(`完成：解壓 ${n} 個檔案到 ${DATA_DIR}`);
