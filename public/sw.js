// يعرض شاشة جازة فوراً عند فتح التطبيق، وصفحة "ما فيه إنترنت" إذا انقطع الاتصال.
// عمداً ما يحفظ أي صفحة أو بيانات من النظام: الجوال قد يستخدمه أكثر من شخص، والأسعار لازم تكون حديثة.
const CACHE = "jaza-offline-2";
const PAGE = "/offline.html";
const OPEN = "/open.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([PAGE, OPEN, "/icon-192.png"].map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  // أيقونة شاشة الفتح من الجوال نفسه
  if (event.request.destination === "image" && new URL(event.request.url).pathname === "/icon-192.png") {
    event.respondWith(caches.match("/icon-192.png").then((icon) => icon ?? fetch(event.request)));
    return;
  }
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // فتح من الأيقونة: /home بدون صفحة قبلها. شاشة الفتح تروح إلى /home?open فما تتكرر.
  if (url.pathname === "/home" && !url.search && !event.request.referrer.startsWith(self.location.origin)) {
    event.respondWith(caches.match(OPEN).then((page) => page ?? fetch(event.request)));
    return;
  }
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(PAGE)) ?? Response.error()));
});

// إشعارات إدارة جازة. الآيفون يلغي الاشتراك إذا وصل إشعار وما انعرض، فنعرض شيئاً دائماً.
self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data.json();
  } catch {}
  const { title = "كاشير جازة", body = "عندك تنبيه جديد", url = "/hq", tag = "jaza", strong = false } = alert;
  event.waitUntil(
    self.registration.showNotification(title, { body, tag, renotify: true, ...(strong && { requireInteraction: true, vibrate: [500, 150, 500, 150, 500, 400, 500, 150, 500, 150, 500, 400, 500, 150, 500, 150, 1000] }), icon: "/icon-192.png", lang: "ar", dir: "rtl", data: { url } }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? "/hq", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async ([open]) => {
      if (!open) return self.clients.openWindow(target.href);
      try {
        await open.navigate(target.href);
        await open.focus();
      } catch {
        await self.clients.openWindow(target.href); // بعض الأجهزة ما تسمح بتغيير صفحة مفتوحة
      }
    }),
  );
});
