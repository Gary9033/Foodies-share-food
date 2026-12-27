// 勾選後隱藏只有脆（Threads）貼文推薦的店；同時有 foodie 推薦的店照樣顯示
export default function ThreadsToggle({ checked, onChange, count }) {
  if (!count) return null;
  return (
    <label className="threads-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>取消脆上推薦<span className="hint">隱藏 {count} 家只有脆（Threads）推薦的店</span></span>
    </label>
  );
}
