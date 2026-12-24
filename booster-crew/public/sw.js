/* 크루원(CrewOne) 웹 푸시 서비스워커 — 최소·안전
 *  · fetch 가로채기/캐싱 없음 → 구버전 사이트가 깨지는 일이 없다.
 *  · push      : showNotification 으로 기기 알림 표시
 *  · notificationclick : payload.url (예: /crews/{id}/room) 로 포커스/오픈
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    try {
      payload = { title: "크루원", body: event.data ? event.data.text() : "" };
    } catch {
      payload = {};
    }
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "크루원";
  const body = typeof payload.body === "string" ? payload.body : "";
  const url = typeof payload.url === "string" && payload.url ? payload.url : "/";
  const tag = typeof payload.tag === "string" && payload.tag ? payload.tag : "crewone";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png?v=9",
      badge: "/icon-192.png?v=9",
      tag,
      renotify: false,
      data: { url, category: payload.category || null },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const rawUrl = typeof data.url === "string" && data.url ? data.url : "/";
  let absolute;
  try {
    absolute = new URL(rawUrl, self.location.origin).href;
  } catch {
    absolute = self.location.origin + "/";
  }

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url === absolute && "focus" in client) {
          return client.focus();
        }
      }
      for (const client of clientList) {
        try {
          if (new URL(client.url).origin === self.location.origin && "focus" in client) {
            await client.focus();
            if ("navigate" in client) {
              try {
                return await client.navigate(absolute);
              } catch {
                return client;
              }
            }
            return client;
          }
        } catch {
          /* ignore */
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absolute);
      }
      return undefined;
    })(),
  );
});
