// Edgeory moved from /tradelogpro/ to /edgeory/ in December 2026.
// DO NOT DELETE: browsers that installed the old web app keep checking this
// file. This worker replaces the old one, sends open windows to /edgeory/ and
// then removes itself. It deletes no caches, so no other app on
// smartappsflow.net is touched; the new /edgeory/ worker clears the old
// edgeory-* caches by itself.
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    self.clients.claim().then(function () {
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    }).then(function (clients) {
      return Promise.all(clients.map(function (client) {
        var url = new URL(client.url);
        if (url.pathname.indexOf('/tradelogpro') !== 0) return null;
        var path = url.pathname.replace(/^\/tradelogpro(\/|$)/, '/edgeory/');
        if (path === '/edgeory/index.html') path = '/edgeory/';
        return client.navigate(path + url.search + url.hash).catch(function () {});
      }));
    }).then(function () {
      return self.registration.unregister();
    })
  );
});
// No fetch handler: every request goes to the network, which serves the
// redirect pages in this folder.
