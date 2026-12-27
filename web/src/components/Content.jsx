import { useState } from "react";

// 原網頁的說明文字（介紹、foodie 名單、篩選方法）
export function Lede({ stats }) {
  return (
    <p className="lede">從 56 位台灣 foodie 的探店貼文整理：原 15 位（含往前挖到 2023 年舊文）之外，第四輪把追蹤數 10 萬以上的探店 foodie 全部加入（新增 41 位、只看最近 50 篇、貼文期間 2023～2026），排除業配、合作與團購文，只留看似自費探店的，全域去重、同店多人推薦併成一卡，共 1,423 家，按縣市、再按區整理。1,423 家全部附店面／餐點照片（來源連結可點開核對）；Google 星數、五星活動與封面已逐家進 Google Maps 查完 1,423 家（2026-12-13）：1375 家有星數與評論數、38 家查無獨立 Google 地點（多為快閃／市場攤位，卡片逐家註明）、7 家地點已查到但尚無評分、30 家 Google 顯示永久歇業；實際價格（2026-12-14 查證）：1,292 家有招牌菜價格、1,337 家有人均，卡片註明人均依據（均消／低消／套餐每人…）與來源；五星／打卡送標記 58 家，只標評論有記載的，沒查到的卡片註明查核結果；封面 1098 家換成 Google 照片，抓不到直連的保留原網路圖並在卡片註明。星數會變動，即時資料點每張卡的「Google Maps」連結看。{stats?.fromExcel > 0 && `之後依實際價格清單再加入 ${stats.fromExcel.toLocaleString()} 家、並合併重複的店，目前共 ${stats.total.toLocaleString()} 家；這批還沒有店面照與 Google 地點資料，卡片的 Google Maps 連結會用店名搜尋。`}點地圖上的縣市開始，也可用搜尋、料理或人均篩選。</p>
  );
}

export function Stats({ stats }) {
  const items = [
    [<><b>{stats.cities}</b> 個縣市有資料</>],
    [<><b>{stats.total}</b> 筆探店紀錄</>],
    [<><b>{stats.withImage}</b> 家有店面照</>],
    [<>Google 已逐家查 <b>{stats.gChecked}</b>／{stats.total} 家</>],
    [<>Google 星數 <b>{stats.withRating}</b> 家</>],
    [<>實際人均 <b>{stats.withAvgPrice}</b> 家</>],
    [<>招牌菜價格 <b>{stats.withDishPrice}</b> 家</>],
    [<>五星／打卡送標記 <b>{stats.withPromo}</b> 家</>],
    [<>以<b>區</b>為最小單位</>],
    [<>貼文期間 <b>2023～2026</b></>],
  ];
  return <div className="stats">{items.map(([x], i) => <span className="stat" key={i}>{x}</span>)}</div>;
}

const FOODIE_PREVIEW = 15;
const fansLabel = (n) => `${(n / 10000).toFixed(1)} 萬`;

export function FoodieSection({ foodies, extra = [] }) {
  const [all, setAll] = useState(false);
  const shown = all ? foodies : foodies.slice(0, FOODIE_PREVIEW);
  return (
    <section className="info" id="foodies">
      <h2>{foodies.length} 位 Foodie</h2>
      <p className="info-sub">依 IG 追蹤數排名，點帳號看備註和核實日期。</p>
      <div className="foodies">
        {shown.map((f) => (
          <details className="foodie" key={f.handle}>
            <summary>
              <span className="rank">{f.rank}</span>
              <span className="handle">{f.handle}</span>
              <span className="fans">{fansLabel(f.fans)}</span>
            </summary>
            <p>追蹤 {f.fans.toLocaleString()}。{f.note}</p>
          </details>
        ))}
      </div>
      {foodies.length > FOODIE_PREVIEW && (
        <button type="button" className="show-all" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? `只顯示前 ${FOODIE_PREVIEW} 名` : `顯示全部 ${foodies.length} 位`}
        </button>
      )}
      {extra.length > 0 && (
        <>
          <h3 className="extra-title">另外 {extra.length} 位：由實際價格清單新增的店帶進來</h3>
          <p className="extra-note">這幾位還沒核實 IG 追蹤數，所以不排名、不列追蹤數；數字是本圖推薦的店家數。</p>
          <div className="foodies extra">
            {extra.map((f) => (
              <div className="foodie plain" key={f.handle}>
                <span className="handle">{f.handle}</span>
                <span className="fans">{f.count} 家</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="method">
        <h2>怎麼篩的、限制在哪</h2>
        <details>
          <summary>先排除行銷與非探店帳號</summary>
          <p>@4foodie 追蹤最高（734,733），但自稱「餐飲行銷｜社群代操」；千千 @khshu_（910,864）是大胃王／自有餐廳開箱、@sour_fooooood（326,035）與 @woodywoody315（263,573）是料理教學、@foodiee_diaryy 榆兒（473,689）以超商／超市／好市多開箱為主，都不是純探店，排除不進名單。</p>
        </details>
        <details>
          <summary>擴充方式（2026-12-13）</summary>
          <p>原 top5 往前挖更舊的 feed／reel（77.food、ovaltine、chianghanc 已挖到底，含 2023 年舊文；teddy 往前 100 篇；nini 往前 200 篇仍 0 家），再加 @khinmap.tw、@chensongeat_、@kelly_foodlife、@papa90242、@bnbnlovefood 各最近 50 篇，共 378 家。第三輪再往下找追蹤數 top5、日期不再往前：@iamteresa0424 大食女、@solo_guide、@mai0721.foodie、@citiesmemory、@taipeifoodie 各只看最近 50 篇，新增 87 家，重複的併成一卡標多人推薦（全圖 20 家），多店懶人包一律拆成一家一卡，總數 <b>465 家</b>。大食女與 SOLO 近期探店文少、萃取量低；@taipeifoodie 有 26 篇因 caption 無地址、區判定不了被捨棄，不寫未標註。</p>
        </details>
        <details>
          <summary>空白縣市</summary>
          <p>基隆、花蓮、雲林、嘉義縣、屏東已補上；第四輪 @keke_foodietw 補上台東（台東市 1 家，轉載型帳號、證據弱）。仍空白：澎湖（nini 澎湖清單 5 家區判定不了，未計入）、金門、連江，標「尚無資料」，不是那些地方沒好吃的。</p>
        </details>
        <details>
          <summary>業配排除</summary>
          <p>caption 含合作、業配、邀約、團購、開團、折扣碼、抽獎等字眼者排除，另人工排除明顯團購與品牌推廣。<b>未標示的業配無法保證排除</b>，只能說看似自費探店；其中 @chensongeat_、@papa90242 多數是完整宣傳式文案，證據強度較弱，引用時請留意。</p>
        </details>
        <details>
          <summary>照片來源順序</summary>
          <p>挑圖照這個順序——<b>1. Google Maps 店家頁／評論裡的圖</b>優先；<b>2. 上網找</b>（公開食記、店家地點頁等，逐家核對店名與分店，分店對不上的不放）；<b>3. foodie 貼文</b>圖／reel 封面（前兩級查不到、或找到的圖無法確定是該分店時才用）。封面優先店面招牌照、其次招牌菜特寫，避免菜單、模糊、太暗與人臉特寫；每張卡附「圖片來源」連結，點開可看原圖／原頁。價錢優先用貼文提及的金額，其次用店家資料價位；營業時間與地址以貼文和店家資料整理，查不到就不寫、不編造。</p>
        </details>
        <details>
          <summary>Google 星數與五星活動（2026-12-13 查證）</summary>
          <p>1,423 家已逐家查完（2026-12-13）：1375 家標 Google 評分與評論數，38 家查無獨立 Google 地點、7 家尚無評分、30 家永久歇業，都在卡片逐家註明，不拿其他平台的評分冒充；星數會變動，<b>即時星數請點卡片的 Google Maps 連結看</b>。<b>實際價格（2026-12-14 查證）：</b>招牌菜價格與人均改用實際價格清單，1,292 家有招牌菜價格、1,337 家有人均（86 家查無），卡片附來源連結與人均依據；部分店家以招牌單品價估人均或為低消，卡片會註明。人均篩選分 NT$200 以下、201–600、601–1,500、1,500 以上四級（價格區間取中點）。封面 1098 家為 Google 照片；查無地點或抓不到 Google 照片直連的保留原網路圖，卡片註明。「五星好評／打卡送」標記只在查到食記或評論記載時才標，並註明記載日期；<b>這類活動會灌水星數，星數僅供參考</b>，活動是否還在進行請以店家現場公告為準。</p>
        </details>
        <details>
          <summary>第四輪（2026-12-13）</summary>
          <p>改規則為追蹤數 10 萬以上的台灣探店 foodie 全部加入。以 IG 關鍵字搜尋候選、核實 293 位追蹤數，排除非台灣、媒體平台、超商型與行銷代操帳號後新增 41 位（名單共 56 位），每位只看最近 50 篇、貼文期間 2023～2026、排除業配，新增 958 家，總數 <b>1,423 家</b>。限制：關鍵字搜尋不是全站排名，名稱不含美食／foodie 字眼的 10 萬帳號可能漏掉，無法保證找齊全台所有人；@keke_foodietw 為彙整轉載型、@hooleefun／@bdfoodies_／@twopigs_travel_food 文案推廣式、@kaohsiung_food caption 過短、@tainanxian_food 為資訊型，證據強度較弱，卡片與名單已註明。新店照片照來源順序補（Google 圖查不到可核實分店者用網路食記圖、再不行用貼文封面），封面優先店面招牌、其次招牌菜，來源連結可點開；新店的 Google 星數／五星活動／封面已於 2026-12-13 逐家查完，結果見卡片與上方說明。</p>
        </details>
        <details>
          <summary>營業狀態未逐一核實</summary>
          <p>本圖含 2023 年舊文與已結束的快閃／限定店（卡片有註明），店家可能已搬遷或停業，出發前請先確認；日期為貼文日期。</p>
        </details>
      </div>
    </section>
  );
}
