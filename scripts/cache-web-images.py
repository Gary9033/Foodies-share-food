# 把店家的網路圖（Excel 圖片網址、照片修正清單的替換圖）下載到 data/images/web/，
# 縮到最長邊 1000px 存成 JPG，網站就改用自己的檔案，不怕原網址失效。
#
#   python scripts/cache-web-images.py           下載還沒存的圖
#   python scripts/cache-web-images.py --prune   另外刪掉已經沒有店家在用的檔案
#
# 先跑 npm run prices（資料庫裡要有最新的圖片網址）。檔名是網址的 SHA-1 前 16 碼，
# server/api.js 用同樣的規則找檔案；找不到就照舊直接連到原網址。
# 跑完要把 data/ 重新打包成 food-data.zip 上傳到 GitHub Release，Cloudflare 建置時才拿得到。
# 需要 Pillow（pip install pillow）。
import hashlib
import io
import ssl
import os
import sqlite3
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "data", "food.db")
OUT = os.path.join(ROOT, "data", "images", "web")
MAX = 1000


def name_of(url):
    return hashlib.sha1(url.encode("utf8")).hexdigest()[:16] + ".jpg"


def get(url, ctx=None):
    url = urllib.parse.quote(url, safe=":/?&=%#+,;@!$*()~[]'")  # 網址裡有中文時要先編碼
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    return urllib.request.urlopen(req, timeout=20, context=ctx)


def fetch(url):
    try:
        res = get(url)
    except urllib.error.URLError as e:
        # Python 內建的憑證清單比瀏覽器舊，有些站會驗不過；只是抓公開圖片，略過驗證重試一次
        if not isinstance(e.reason, ssl.SSLError):
            raise
        res = get(url, ssl._create_unverified_context())
    with res:
        if not res.headers.get("Content-Type", "").startswith("image/"):
            raise ValueError(f"不是圖片（{res.headers.get('Content-Type')}）")
        data = res.read()
    im = Image.open(io.BytesIO(data))
    im = im.convert("RGB")
    im.thumbnail((MAX, MAX))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=82, optimize=True)
    return buf.getvalue()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    os.makedirs(OUT, exist_ok=True)
    db = sqlite3.connect(DB)
    rows = db.execute("SELECT id, name, img_url FROM shops WHERE img_url IS NOT NULL").fetchall()
    want = {name_of(u): (i, n, u) for i, n, u in rows}
    have = set(os.listdir(OUT))
    todo = [v for k, v in want.items() if k not in have]
    print(f"{len(want)} 張網路圖，已存 {len(want) - len(todo)}，要下載 {len(todo)}")

    def one(job):
        i, n, u = job
        try:
            data = fetch(u)
            with open(os.path.join(OUT, name_of(u)), "wb") as f:
                f.write(data)
            return None
        except Exception as e:
            return f"  {i} {n}：{e}"

    with ThreadPoolExecutor(12) as ex:
        fails = [r for r in ex.map(one, todo) if r]
    if fails:
        print(f"⚠ {len(fails)} 張下載失敗（網站會照舊連原網址）：")
        print("\n".join(fails))

    if "--prune" in sys.argv:
        extra = [f for f in os.listdir(OUT) if f not in want]
        for f in extra:
            os.remove(os.path.join(OUT, f))
        print(f"刪掉 {len(extra)} 張沒在用的檔案")
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"data/images/web/ 共 {len(os.listdir(OUT))} 張，{total / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
