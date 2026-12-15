import { useEffect, useRef, useState } from "react";
import { api, useApi, bandLabel } from "../api.js";
import ShopCard from "./ShopCard.jsx";

const PRICE_OPTS = [["", "不限"], ...["1", "2", "3", "4"].map((b) => [b, bandLabel(+b)]), ["none", "未查到"]];
const STAR_OPTS = [["", "不限"], ["has", "有 Google 星數"], ["45", "4.5 ★ 以上"], ["48", "4.8 ★ 以上"], ["promo", "有五星／打卡送標記"]];
// 三個轉輪依序停下；前兩個停在中獎店後，第三個多轉一下、
// 中途閃過別家製造差一點的懸念，最後仍停回中獎店（必中）
const STOP_AT = [650, 1100, 2150];
const DECOY_AT = 1600;

const randOf = (arr) => arr[Math.floor(Math.random() * arr.length)];
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function CoinOpts({ value, opts, onPick }) {
  return (
    <div className="coin-opts">
      {opts.map(([v, label]) => (
        <button key={v} type="button" className={"coin-opt" + (value === v ? " sel" : "")} onClick={() => onPick(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Reel({ cell, mid }) {
  const cls = ["reel", mid && "mid", ...Object.keys(cell.flags).filter((k) => cell.flags[k])].filter(Boolean).join(" ");
  const shop = cell.shop;
  return (
    <div className={cls}>
      <img alt={shop?.name || ""} src={shop?.img || undefined} style={{ visibility: shop?.img ? "visible" : "hidden" }} />
      <div className="rname">{shop?.name}</div>
    </div>
  );
}

const emptyCell = () => ({ shop: null, flags: {} });

export default function SlotMachine({ meta }) {
  const [slot, setSlot] = useState({ city: "", district: "", cat: "", price: "", star: "" });
  const [spinning, setSpinning] = useState(false);
  const [cells, setCells] = useState(null);
  const [winner, setWinner] = useState(null);
  const [error, setError] = useState(null);
  const timers = useRef([]);
  const pool = useApi("/slot", slot);
  const count = pool.data?.count ?? 0;

  const clearTimers = () => { timers.current.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers.current = []; };
  useEffect(() => clearTimers, []);

  const set = (patch) => setSlot((s) => ({ ...s, ...patch }));
  const dists = slot.city ? meta.districts.filter((d) => d.city === slot.city).map((d) => d.district).sort() : [];
  const catOpts = [["", "不限"], ...meta.categories.map((c) => [c, c])];

  const updateCell = (i, fn) => setCells((cs) => cs.map((c, j) => (j === i ? fn(c) : c)));

  async function pull() {
    if (spinning || !count) return;
    setError(null);
    setSpinning(true);
    let r;
    try {
      r = await api("/slot/spin", slot);
    } catch (e) {
      setError(e.message); setSpinning(false); return;
    }
    if (!r.pick) { setSpinning(false); return; }
    const { pick, decoy } = r;
    const reel = r.reel.length ? r.reel : [pick];
    setWinner(null);
    clearTimers();

    const finish = () => {
      setCells([0, 1, 2].map(() => ({ shop: pick, flags: { win: true } })));
      setWinner(pick);
      setSpinning(false);
    };
    if (reducedMotion()) { finish(); return; }

    setCells([0, 1, 2].map(() => ({ shop: randOf(reel), flags: { spin: true } })));
    if (decoy) {
      timers.current.push(setTimeout(() => {
        setCells((cs) => cs.map((c, i) => (i < 2 ? { ...c, flags: { ...c.flags, pair: true } } : { ...c, shop: decoy })));
      }, DECOY_AT));
    }
    let stopped = 0;
    STOP_AT.forEach((ms, i) => {
      const iv = setInterval(() => updateCell(i, (c) => (c.flags.spin ? { ...c, shop: randOf(reel) } : c)), 75);
      timers.current.push(iv);
      timers.current.push(setTimeout(() => {
        clearInterval(iv);
        updateCell(i, (c) => ({ shop: pick, flags: { ...c.flags, spin: false, stopped: true } }));
        if (++stopped === STOP_AT.length) finish();
      }, ms));
    });
  }

  return (
    <section id="slot" className="slotbox" aria-label="拉霸機：今天吃什麼">
      <h2>拉霸機：今天吃什麼？</h2>
      <p className="sub">先投幣選條件（縣市／區、料理、人均、星數），再拉霸：<b>三個轉輪最後一定停在同一家，中獎必中</b>，轉出今天推薦吃的那家。</p>
      <div className="coins">
        <div className="coin-card">
          <div className="coin-head"><span className="coin">縣</span>去哪個縣市／區？</div>
          <select aria-label="縣市" value={slot.city} onChange={(e) => set({ city: e.target.value, district: "" })}>
            <option value="">全台灣</option>
            {meta.cities.map((c) => <option key={c.city}>{c.city}</option>)}
          </select>
          <select aria-label="區" value={slot.district} disabled={!slot.city} onChange={(e) => set({ district: e.target.value })}>
            <option value="">全部區</option>
            {dists.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <div className="coin-card">
          <div className="coin-head"><span className="coin">吃</span>想吃什麼料理？</div>
          <CoinOpts value={slot.cat} opts={catOpts} onPick={(v) => set({ cat: v })} />
        </div>
        <div className="coin-card">
          <div className="coin-head"><span className="coin">價</span>人均預算？</div>
          <CoinOpts value={slot.price} opts={PRICE_OPTS} onPick={(v) => set({ price: v })} />
        </div>
        <div className="coin-card">
          <div className="coin-head"><span className="coin">★</span>星數門檻？</div>
          <CoinOpts value={slot.star} opts={STAR_OPTS} onPick={(v) => set({ star: v })} />
        </div>
      </div>

      <div className="slot-row">
        <button className="lever" type="button" disabled={!count || spinning} onClick={pull}>
          {spinning ? "轉動中…" : winner ? "再玩一局！" : "拉霸！"}
        </button>
        <span className="pool">
          {pool.data && (count
            ? <>符合條件 <b>{count}</b> 家，拉霸必中一家</>
            : "沒有符合條件的店，換一枚硬幣試試（星數已查的店目前較少）")}
        </span>
      </div>

      {cells && (
        <div className="reels">
          {cells.map((c, i) => <Reel key={i} cell={c} mid={i === 1} />)}
        </div>
      )}
      <div className="slot-result" aria-live="polite">
        {error && <p className="slot-status miss">{error}</p>}
        {winner && (
          <>
            <p className="slot-status win">
              ★ 三個一樣，中獎！今天就吃這家 ★
              <span className="hint">{winner.city} {winner.district}</span>
            </p>
            <div className="cards"><ShopCard shop={winner} showPlace /></div>
          </>
        )}
      </div>
    </section>
  );
}
