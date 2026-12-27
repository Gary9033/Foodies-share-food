import { useState } from "react";

const ext = { target: "_blank", rel: "noopener" };

// Google 星數：數字放大（像 Tabelog），星星用寬度表示小數
export function Score({ shop: s }) {
  if (!s.grating) return <span className="score none">{s.googleStatus || "尚無 Google 評分"}</span>;
  return (
    <span className="score" title={s.gChecked ? `Google Maps 查核 ${s.gChecked}` : undefined}>
      <b>{s.grating.toFixed(1)}</b>
      <span className="stars" aria-hidden="true"><span style={{ width: `${(s.grating / 5) * 100}%` }} /></span>
      {s.gcount != null && <span className="cnt">{s.gcount.toLocaleString()} 則</span>}
      {s.googleStatus && <span className="warn">{s.googleStatus}</span>}
    </span>
  );
}

// 人均：$ 符號表示分級（像 Google Maps），後面寫實際金額
export function PriceLevel({ shop: s }) {
  if (!s.avgPrice) return <span className="plevel none">人均未查到</span>;
  return (
    <span className="plevel" title={s.avgBasis || undefined}>
      {s.avgBand && (
        <span className="dollars" aria-hidden="true">
          {"$".repeat(s.avgBand)}<i>{"$".repeat(4 - s.avgBand)}</i>
        </span>
      )}
      人均 {s.avgPrice}
    </span>
  );
}

export default function ShopCard({ shop: s, showPlace, detailsOpen = false }) {
  const [imgOk, setImgOk] = useState(true);
  const note = s.note?.replace(/^[；;，,、\s]+/, "");
  const info = [
    ["地址", s.addr],
    ["營業", s.hours],
    ["代表", s.offerings],
    ["電話", s.phone],
  ].filter(([, v]) => v);
  const hasMore = info.length || s.priceSources || s.priceNote || s.priceLinks.length || s.imgSrc || s.imgNote ||
    s.gratingSrc || s.site || s.url2 || (!s.promo && s.promoChecked);

  return (
    <article className="card">
      <div className="card-photo">
        {s.img && imgOk ? (
          <img src={s.img} alt={`${s.name} 店面或代表餐點照片`} loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
        ) : (
          <div className="no-photo"><span>{s.type || s.category}</span><small>還沒有照片，可到 Google Maps 看</small></div>
        )}
        {s.foodies.length > 1 && <span className="ribbon">{s.foodies.length} 位 foodie 推薦</span>}
      </div>

      <div className="card-body">
        <div className="card-kicker">
          <span className="cat">{s.category}</span>
          {showPlace && <span>{s.city} {s.district}</span>}
        </div>
        <h3>{s.name}</h3>
        <div className="card-scores">
          <Score shop={s} />
          <PriceLevel shop={s} />
        </div>
        {s.type && s.type !== s.dish && <div className="ctype">{s.type}</div>}
        {s.dishPrice ? (
          <div className="dish">招牌 {s.dish || "菜色"}<b>{s.dishPrice}</b>{s.priceStatus === "部分" && <small>部分查到</small>}</div>
        ) : (
          s.price && <div className="dish">{s.price}<small>{s.priceSrc || "貼文菜單價"}</small></div>
        )}
        {s.promo && (
          <div className="promo">
            {s.promo}
            {s.promoSrc && <a href={s.promoSrc} {...ext}>來源{s.promoWhen && `（${s.promoWhen}）`}</a>}
          </div>
        )}
        {note && <p className="note">{note}</p>}

        <div className="by">
          {s.foodies.map((h) => <span key={h} className="handle">{h}</span>)}
          {s.date && <span className="date">{s.date}</span>}
        </div>
        <div className="actions">
          {s.url && <a className="act" href={s.url} {...ext}>看原貼文</a>}
          {s.gmaps && <a className="act" href={s.gmaps} {...ext}>Google Maps</a>}
        </div>

        {hasMore ? (
          <details className="more" open={detailsOpen}>
            <summary>價格來源與店家資訊</summary>
            {info.length > 0 && (
              <ul className="info-list">{info.map(([k, v]) => <li key={k}><b>{k}</b>{v}</li>)}</ul>
            )}
            {(s.priceSources || s.priceNote) && (
              <p className="evidence">
                {s.priceSources && <>價格來源：{s.priceSources}{s.priceChecked && `（查證 ${s.priceChecked}）`}</>}
                {s.priceNote && <>{s.priceSources && "；"}{s.priceNote}</>}
              </p>
            )}
            {!s.promo && s.promoChecked && <p className="evidence">五星／打卡送：{s.promoChecked}</p>}
            {s.imgNote && <p className="evidence">{s.imgNote}</p>}
            <div className="more-links">
              {s.url2 && <a href={s.url2} {...ext}>{s.url2Label || "另一篇貼文"}</a>}
              {s.priceLinks.map((u, i) => (
                <a key={u} href={u} {...ext}>價格來源{s.priceLinks.length > 1 ? ` ${i + 1}` : ""}</a>
              ))}
              {s.gratingSrc && <a href={s.gratingSrc} {...ext}>星數來源</a>}
              {s.site && <a href={s.site} {...ext}>店家頁面</a>}
              {s.imgSrc && <a href={s.imgSrc} {...ext}>圖片來源</a>}
            </div>
          </details>
        ) : null}
      </div>
    </article>
  );
}
