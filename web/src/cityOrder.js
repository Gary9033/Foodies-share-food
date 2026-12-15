// 縣市的地理順序：北部 → 西部沿海往南 → 南部 → 東部往北繞回（離島最後）
export const CITY_ORDER = [
  "基隆市", "台北市", "新北市", "桃園市", "新竹市", "新竹縣", "苗栗縣",
  "台中市", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣",
  "台南市", "高雄市", "屏東縣",
  "台東縣", "花蓮縣", "宜蘭縣",
  "澎湖縣", "金門縣", "連江縣",
];
const rank = (name) => { const i = CITY_ORDER.indexOf(name); return i < 0 ? CITY_ORDER.length : i; };
export const byGeo = (get = (x) => x) => (a, b) => rank(get(a)) - rank(get(b));
export const geoIndex = rank;
