import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api, useApi, bandLabel } from "../api.js";
import ShopCard from "./ShopCard.jsx";
import { byGeo } from "../cityOrder.js";
import { reducedMotion } from "../motion.js";

const PRICE_OPTS = [["", "不限"], ...["1", "2", "3", "4"].map((b) => [b, bandLabel(+b)]), ["none", "未查到"]];
const STAR_OPTS = [["", "不限"], ["has", "有 Google 星數"], ["45", "4.5 ★ 以上"], ["48", "4.8 ★ 以上"], ["promo", "有五星／打卡送標記"]];

// 轉輪：一長條店家往上捲，越轉越慢，最後喀一聲卡定。
// 第一、二輪先停在中獎店；第三輪先停在「差一點」那家，頓一下，再跳進中獎店（必中）。
const SPINS = [
  { cells: 16, ms: 1500 },
  { cells: 22, ms: 2050 },
  { cells: 30, ms: 3000, tease: true },
];
const SPIN_EASE = "cubic-bezier(0.12, 0.7, 0.2, 1)"; // 起步很快、尾段拉長的減速
const CLUNK_EASE = "cubic-bezier(0.34, 1.56, 0.64, 1)"; // 卡定時的小回彈
const BULBS = 22;
const BURST = 22;

const randOf = (arr) => arr[Math.floor(Math.random() * arr.length)];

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

function Cell({ shop }) {
  if (!shop) return <div className="cell idle"><span>？</span></div>;
  return (
    <div className="cell">
      {shop.img ? <img alt="" src={shop.img} loading="eager" decoding="async" referrerPolicy="no-referrer" /> : <span className="cell-noimg">{shop.category || "店"}</span>}
      <div className="cell-name">{shop.name}</div>
    </div>
  );
}

function Bulbs() {
  return (
    <div className="bulbs" aria-hidden="true">
      {Array.from({ length: BULBS }, (_, i) => <i key={i} className="bulb" />)}
    </div>
  );
}

export default function SlotMachine({ meta, nothreads, toggle }) {
  const [slot, setSlot] = useState({ city: "", district: "", cat: "", meal: "", price: "", star: "" });
  const [phase, setPhase] = useState("idle"); // idle | spinning | tease | win
  const [strips, setStrips] = useState([[null], [null], [null]]);
  const [landed, setLanded] = useState([false, false, false]);
  const [winner, setWinner] = useState(null);
  const [round, setRound] = useState(0);
  const [error, setError] = useState(null);
  const stripRefs = useRef([]);
  const burstRef = useRef(null);
  const leverRef = useRef(null);
  const running = useRef([]);
  const timers = useRef([]);
  const pool = useApi("/slot", { ...slot, nothreads });
  const count = pool.data?.count ?? 0;
  const spinning = phase === "spinning" || phase === "tease";

  const stopAll = () => {
    running.current.forEach((a) => a.cancel());
    running.current = [];
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => stopAll, []);

  const set = (patch) => setSlot((s) => ({ ...s, ...patch }));
  const dists = slot.city ? meta.districts.filter((d) => d.city === slot.city).map((d) => d.district).sort() : [];
  const catOpts = [["", "不限"], ...meta.categories.map((c) => [c, c])];
  const mealOpts = [["", "不限"], ...meta.meals.map((m) => [m, m]), ["none", "時段不明"]];

  function pullLever() {
    if (reducedMotion() || !leverRef.current) return;
    leverRef.current.animate(
      [{ transform: "rotate(0deg)" }, { transform: "rotate(58deg)", offset: 0.35 }, { transform: "rotate(-6deg)", offset: 0.75 }, { transform: "rotate(0deg)" }],
      { duration: 650, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
    );
  }

  function celebrate() {
    const host = burstRef.current;
    if (!host || reducedMotion()) return;
    for (let i = 0; i < BURST; i++) {
      const el = document.createElement("span");
      const star = i % 3 === 0;
      el.className = star ? "burst-star" : "burst-coin";
      el.textContent = star ? "★" : "吃";
      host.appendChild(el);
      const ang = (-90 + (Math.random() * 150 - 75)) * (Math.PI / 180);
      const dist = 140 + Math.random() * 170;
      const x = Math.cos(ang) * dist, y = Math.sin(ang) * dist;
      const r = Math.random() * 540 - 270;
      const a = el.animate(
        [
          { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
          { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1) rotate(${r / 2}deg)`, opacity: 1, offset: 0.42, easing: "cubic-bezier(0.55, 0, 1, 0.45)" },
          { transform: `translate(calc(-50% + ${x * 1.25}px), calc(-50% + ${y + 320}px)) scale(.9) rotate(${r}deg)`, opacity: 0 },
        ],
        { duration: 1150 + Math.random() * 350, delay: Math.random() * 120, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" },
      );
      a.onfinish = a.oncancel = () => el.remove();
    }
  }

  async function pull() {
    if (spinning || !count) return;
    pullLever();
    setError(null);
    let r;
    try {
      r = await api("/slot/spin", { ...slot, nothreads });
    } catch (e) {
      setError(e.message); return;
    }
    if (!r.pick) return;
    const { pick, decoy } = r;
    const pool = r.reel.length ? r.reel : [pick];
    stopAll();

    const finish = () => {
      setLanded([true, true, true]);
      setWinner(pick);
      setRound((n) => n + 1);
      setPhase("win");
      celebrate();
    };

    if (reducedMotion()) {
      setStrips([[pick], [pick], [pick]]);
      finish();
      return;
    }

    // 每條轉輪：目前畫面上的店 → 一長串隨機店 →（第三輪：差一點那家）→ 中獎店 → 下面再露一家
    const next = SPINS.map((s, i) => {
      const cur = strips[i][strips[i].length - 2] ?? strips[i][0] ?? null;
      const mids = Array.from({ length: s.cells }, () => randOf(pool));
      const tail = randOf(pool);
      return s.tease && decoy ? [cur, ...mids, decoy, pick, tail] : [cur, ...mids, pick, tail];
    });
    flushSync(() => {
      setWinner(null);
      setLanded([false, false, false]);
      setStrips(next);
      setPhase("spinning");
    });

    let done = 0;
    SPINS.forEach((s, i) => {
      const el = stripRefs.current[i];
      const cellH = el.firstElementChild.getBoundingClientRect().height;
      const at = (idx) => `translateY(${(0.25 - idx) * cellH}px)`;
      const pickIdx = next[i].length - 2;
      const frames = s.tease && decoy
        ? [
            { transform: at(0), filter: "blur(0px)" },
            { transform: at(4), filter: "blur(3px)", offset: 0.12 },
            { transform: at(pickIdx - 1.06), filter: "blur(0px)", offset: 0.66, easing: CLUNK_EASE },
            { transform: at(pickIdx - 1), offset: 0.7 },
            { transform: at(pickIdx - 0.9), offset: 0.84, easing: CLUNK_EASE }, // 抖一下：好像要掉回去
            { transform: at(pickIdx), filter: "blur(0px)" },
          ]
        : [
            { transform: at(0), filter: "blur(0px)" },
            { transform: at(4), filter: "blur(3px)", offset: 0.15 },
            { transform: at(pickIdx + 0.08), filter: "blur(0px)", offset: 0.9, easing: CLUNK_EASE },
            { transform: at(pickIdx), filter: "blur(0px)" },
          ];
      const anim = el.animate(frames, { duration: s.ms, easing: SPIN_EASE, fill: "forwards" });
      running.current.push(anim);
      if (s.tease && decoy) timers.current.push(setTimeout(() => setPhase("tease"), s.ms * 0.62));
      anim.finished.then(() => {
        setLanded((l) => l.map((v, j) => (j === i ? true : v)));
        if (++done === SPINS.length) finish();
      }).catch(() => {});
    });
  }

  const pair = landed[0] && landed[1] && !landed[2];

  return (
    <section id="slot" className="slotbox" aria-label="拉霸機：今天吃什麼">
      <h2>拉霸機：今天吃什麼？</h2>
      <p className="sub">先投幣選條件（縣市／區、料理、時段、人均、星數），再拉霸：<b>三個轉輪最後一定停在同一家，中獎必中</b>，轉出今天推薦吃的那家。</p>
      <div className="coins">
        <div className="coin-card">
          <div className="coin-head"><span className="coin">縣</span>去哪個縣市／區？</div>
          <select aria-label="縣市" value={slot.city} onChange={(e) => set({ city: e.target.value, district: "" })}>
            <option value="">全台灣</option>
            {[...meta.cities].sort(byGeo((c) => c.city)).map((c) => <option key={c.city}>{c.city}</option>)}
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
          <div className="coin-head"><span className="coin">時</span>哪一餐？</div>
          <CoinOpts value={slot.meal} opts={mealOpts} onPick={(v) => set({ meal: v })} />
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

      {toggle}

      <div className={`machine is-${phase}`}>
        <div className="cabinet">
          <Bulbs />
          <div className="reels-row">
            {strips.map((strip, i) => (
              <div key={i} className={"window" + (landed[i] ? " landed" : "") + (pair && i < 2 ? " pair" : "") + (phase === "tease" && i === 2 ? " teasing" : "")}>
                <div className="reel-strip" ref={(el) => (stripRefs.current[i] = el)}>
                  {strip.map((s, j) => <Cell key={j} shop={s} />)}
                </div>
              </div>
            ))}
            <div className="payline" aria-hidden="true" />
            <div className="burst" ref={burstRef} aria-hidden="true" />
          </div>
          <Bulbs />
        </div>
        <button type="button" className="lever-arm" ref={leverRef} disabled={!count || spinning} onClick={pull} aria-label="拉下拉桿">
          <span className="knob" />
        </button>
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

      <div className="slot-result" aria-live="polite">
        {error && <p className="slot-status miss">{error}</p>}
        {winner && (
          <div key={round} className="win-in">
            <p className="slot-status win">
              ★ 三個一樣，中獎！今天就吃這家 ★
              <span className="hint">{winner.city} {winner.district}</span>
            </p>
            <div className="cards"><ShopCard shop={winner} showPlace /></div>
          </div>
        )}
      </div>
    </section>
  );
}
