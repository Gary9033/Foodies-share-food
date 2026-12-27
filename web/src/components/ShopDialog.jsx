import { useEffect, useRef } from "react";
import ShopCard from "./ShopCard.jsx";

// 點店家後跳出的完整卡片（精選列、店家列表共用）。沒給 onDistrict 就不顯示「看其他推薦」。
// 用原生 <dialog>：Esc 可關、焦點會回到原本點的那張
export default function ShopDialog({ shop, onClose, onDistrict }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  const close = () => ref.current.close();
  // StrictMode 會關掉再重開，遲到的 close 事件不算使用者關閉
  const closed = () => { if (!ref.current?.open) onClose(); };

  return (
    <dialog ref={ref} className="shop-dialog" aria-label={shop.name} onClose={closed}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="shop-dialog-body">
        <button type="button" className="dialog-close" aria-label="關閉" onClick={close}>×</button>
        <ShopCard shop={shop} showPlace detailsOpen />
        {onDistrict && <button type="button" className="act dialog-more" onClick={() => { close(); onDistrict(shop); }}>
          看{shop.city}{shop.district}其他推薦
        </button>}
      </div>
    </dialog>
  );
}
