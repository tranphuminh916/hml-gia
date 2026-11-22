// Tử Vi Bí Điển – bộ đệm để mở nhanh như ứng dụng và lập lá số được khi mất mạng.
// Phần luận và mọi lệnh gửi máy chủ (Apps Script, Firebase) luôn đi thẳng mạng, không lưu.
const VER = "bd-app-2";
const CDN = "bd-cdn-1";
const SHELL = [
  "./", "./index.html", "./config.js", "./manifest.webmanifest",
  "./py-bundle.json", "./docs.json",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VER).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VER && k !== CDN).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Thư viện cố định phiên bản (Pyodide, Firebase, phông chữ): lấy trong bộ đệm trước.
function laThuVien(u) {
  return (u.hostname === "cdn.jsdelivr.net" && /\/pyodide/.test(u.pathname)) ||
    (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) ||
    u.hostname === "fonts.gstatic.com" || u.hostname === "fonts.googleapis.com";
}

// Tệp của trang: lấy bản mới trên mạng; mạng yếu quá 4 giây hoặc mất mạng thì dùng bản đã lưu.
async function mangTruoc(req) {
  const c = await caches.open(VER);
  const cu = await c.match(req, { ignoreSearch: true }) ||
    (req.mode === "navigate" ? await c.match("./index.html") : undefined);
  const moi = fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()); return r; });
  if (!cu) return moi;
  const cho = new Promise((ok) => setTimeout(() => ok(cu), 4000));
  return Promise.race([moi.catch(() => cu), cho]);
}

async function demTruoc(req) {
  const c = await caches.open(CDN);
  const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone());
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) { e.respondWith(mangTruoc(req)); return; }
  if (laThuVien(u)) { e.respondWith(demTruoc(req)); return; }
  // Còn lại (script.google.com, Firebase, reCAPTCHA…) để trình duyệt tự xử lý.
});
