// 住所入力補助のオフラインキャッシュ。
// iOSがタブを破棄して再読み込みしても、キャッシュから即座に表示する。
// 対象は住所入力ページとその付属ファイルだけ（ui.html / map.html には干渉しない）。
const CACHE = "address-v2";
const ASSETS = ["address.html", "manifest.webmanifest", "address-icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const name = url.pathname.split("/").pop();
  if (!ASSETS.includes(name)) return;
  // stale-while-revalidate: キャッシュを即返しつつ裏で最新化する
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      const network = fetch(event.request)
        .then((res) => {
          if (res.ok) cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
