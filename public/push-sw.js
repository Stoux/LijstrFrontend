// Angular's service worker (app shell caching) plus Lijstr's push payload
// {title, body, url, tag}; the tag is the bundle key, so a newer push replaces the older one.
importScripts('./ngsw-worker.js');

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Lijstr', body: event.data ? event.data.text() : '' };
  }
  // ngsw shows `{notification: …}` payloads itself
  if (data.notification) return;
  event.waitUntil(
    self.registration.showNotification(data.title || 'Lijstr', {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url || '/inbox' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  const url = event.notification.data && event.notification.data.url;
  if (!url) return;
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
