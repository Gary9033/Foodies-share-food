// 用餐時段：由營業時間文字（hours）推算，一家店可以同時屬於多個時段。
// 只要某一天的某段營業時間，和該時段重疊滿 60 分鐘就算；沒有營業時間的店回傳空陣列（時段不明）。
const MEALS = [
  ["早餐", 6 * 60, 10 * 60 + 30],
  ["午餐", 11 * 60, 14 * 60],
  ["晚餐", 17 * 60 + 30, 21 * 60],
];
const MIN_OVERLAP = 60;
const DAY = 24 * 60;

export const MEAL_NAMES = MEALS.map((m) => m[0]);

export function mealsOf(hours) {
  if (!hours) return [];
  if (/24\s*小時/.test(hours)) return [...MEAL_NAMES];
  const spans = [...hours.matchAll(/(\d{1,2}):(\d{2})\s*[–—\-～~]\s*(\d{1,2}):(\d{2})/g)].map((m) => {
    const [h1, m1, h2, m2] = m.slice(1).map(Number);
    const start = h1 * 60 + m1;
    const end = h2 * 60 + m2;
    return [start, end <= start ? end + DAY : end]; // 跨過午夜
  });
  const overlap = ([s, e], from, to) => Math.min(e, to) - Math.max(s, from);
  return MEALS.filter(([, from, to]) => spans.some((x) =>
    overlap(x, from, to) >= MIN_OVERLAP || overlap(x, from + DAY, to + DAY) >= MIN_OVERLAP)).map((m) => m[0]);
}
