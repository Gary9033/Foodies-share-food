import { useEffect, useState } from "react";

function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== "" && v != null) p.set(k, v);
  const s = p.toString();
  return s ? "?" + s : "";
}

export async function api(path, params = {}, { signal } = {}) {
  const res = await fetch("/api" + path + qs(params), { signal });
  if (!res.ok) throw new Error(`API ${path} 失敗（${res.status}）`);
  return res.json();
}

// 依 params 取資料；params 變動就重抓，舊請求會被取消。skip 為 true 時不抓。
export function useApi(path, params = {}, skip = false) {
  const key = path + qs(params);
  const [state, setState] = useState({ data: null, error: null, loading: !skip });
  useEffect(() => {
    if (skip) { setState({ data: null, error: null, loading: false }); return; }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path, params, { signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => { if (error.name !== "AbortError") setState({ data: null, error, loading: false }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, skip]);
  return state;
}

// 人均分級標籤（級距同 scripts/prices.mjs 的 AVG_BANDS）
const BAND_LABELS = { 1: "NT$200 以下", 2: "NT$201–600", 3: "NT$601–1,500", 4: "NT$1,500 以上" };
export function bandLabel(b) {
  return BAND_LABELS[b] || "未查到";
}
