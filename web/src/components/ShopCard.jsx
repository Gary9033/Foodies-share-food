import { useState } from "react";

const ext = { target: "_blank", rel: "noopener" };

export default function ShopCard({ shop: s, showPlace }) {
  const [imgOk, setImgOk] = useState(true);

  const info = [
    ["地址", s.addr],
    ["營業", s.hours],
    ["代表", s.offerings],
    ["電話", s.phone],
  ].filter(([, v]) => v);

  return (
    <article className="card">
      {s.img ? (
        <div className="photo-wrap">
          <span>{s.type || s.name}</span>
          {imgOk && (
            <img className="photo" src={s.img} alt={`${s.name} 店面或代表餐點照片`} loading="lazy"
              onError={() => setImgOk(false)} />
          )}
        </div>
      ) : (
        <div className="photo-fallback">
          {s.type || "美食"}
          <br />
          <span style={{ fontWeight: 400, fontSize: ".85rem" }}>照片見 Google Maps</span>
        </div>
      )}

      <div className="body">
        <h3>
          {s.name}
          {s.foodies.length > 1 && <span className="badge">多人推薦</span>}
          {s.grating ? (
            <>
              <span className="grating" title={s.gChecked ? `Google Maps 查核 ${s.gChecked}` : undefined}>
                Google {s.grating.toFixed(1)} ★{s.gcount != null && `（${s.gcount.toLocaleString()} 則）`}
              </span>
              {s.googleStatus && <span className="grating miss">{s.googleStatus}</span>}
            </>
          ) : (
            <span className="grating miss">{s.googleStatus || "Google 星數未查到"}</span>
          )}
          {s.avgPrice ? (
            <span className="pband" title={s.avgBasis || undefined}>
              人均 {s.avgPrice}{s.avgBasis && s.avgBasis !== "人均" ? `（${s.avgBasis}）` : ""}
            </span>
          ) : (
            <span className="pband miss">人均未查到</span>
          )}
        </h3>

        {s.type && <div className="type">{s.type}</div>}
        {s.dishPrice ? (
          <div className="price">
            {s.dish ? `${s.dish} ` : "招牌菜 "}{s.dishPrice}
            {s.priceStatus === "部分" && <span className="src">（部分查到）</span>}
          </div>
        ) : (
          s.price && (
            <div className="price">
              {s.price}<span className="src">{s.priceSrc || "貼文菜單價"}</span>
            </div>
          )
        )}
        {s.promo ? (
          <div className="promo">
            ★ {s.promo}
            {s.promoSrc && <a href={s.promoSrc} {...ext}>來源{s.promoWhen && `（${s.promoWhen}）`} ↗</a>}
          </div>
        ) : (
          s.promoChecked && <div className="checked">五星／打卡送：{s.promoChecked}</div>
        )}
        {(s.priceSources || s.priceNote) && (
          <div className="evidence">
            {s.priceSources && <>價格來源：{s.priceSources}{s.priceChecked && `（查證 ${s.priceChecked}）`}</>}
            {s.priceNote && <>{s.priceSources && "；"}{s.priceNote}</>}
          </div>
        )}
        {s.note && <p className="note">{s.note}</p>}
        {info.length > 0 && (
          <ul className="info-list">
            {info.map(([k, v]) => <li key={k}><b>{k}</b>{v}</li>)}
          </ul>
        )}

        <div className="meta">
          <span>{showPlace && `${s.city} ${s.district} · `}{s.foodies.join("、")}</span>
          {s.date && <span>{s.date}</span>}
          {s.url && <a href={s.url} {...ext}>看原貼文 ↗</a>}
          {s.url2 && <a href={s.url2} {...ext}>{s.url2Label || "另一篇貼文"} ↗</a>}
          {s.gmaps && <a href={s.gmaps} {...ext}>Google Maps ↗</a>}
          {s.gratingSrc && <a href={s.gratingSrc} {...ext}>星數來源 ↗</a>}
          {s.priceLinks.map((u, i) => (
            <a key={u} href={u} {...ext}>價格來源{s.priceLinks.length > 1 ? ` ${i + 1}` : ""} ↗</a>
          ))}
          {s.site && <a href={s.site} {...ext}>店家頁面 ↗</a>}
          {s.imgSrc && <a href={s.imgSrc} {...ext}>圖片來源 ↗</a>}
          {s.imgNote && <span>{s.imgNote}</span>}
        </div>
      </div>
    </article>
  );
}
