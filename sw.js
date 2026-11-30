// Service worker da Ágora: só as notificações (o lembrete do ofício). Não guarda nada em cache,
// para o site nunca ficar preso numa versão velha. Servido com Cache-Control: no-cache (_headers).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let m = {};
  try {
    m = event.data ? event.data.json() : {};
  } catch {
    m = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(self.registration.showNotification(m.title || "Ágora", {
    body: m.body || "",
    icon: "/img/icone-192.png",
    lang: "pt-BR",
    tag: m.tag || "agora",
    data: { url: m.url || "/portal.html" },
  }));
});

// Toque na notificação: volta para a aba da Ágora que já estiver aberta naquela página, ou abre uma.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const alvo = new URL(event.notification.data?.url || "/portal.html", self.location.origin);
  if (alvo.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const mesma = abertas.find((c) => new URL(c.url).pathname === alvo.pathname);
    if (mesma) return mesma.focus();
    return self.clients.openWindow(alvo.href);
  })());
});
