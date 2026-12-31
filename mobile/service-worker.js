self.addEventListener("install", (event) => event.waitUntil(caches.open(version).then((cache) => cache.addAll(files))));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("teach-me-") && name !== version) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version);
      return (await cache.match(request.mode === "navigate" ? "./index.html" : request, { ignoreSearch: true })) || fetch(request);
    })(),
  );
});
