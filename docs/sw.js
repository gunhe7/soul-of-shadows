// 예전에 이 주소에서 게임을 한 브라우저에 저장된 게임을 치운다. 이제 여기에는 내려받기 화면만 있다
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await caches.delete('soul-of-shadows'); // 같은 주소를 쓰는 다른 게임의 저장소는 건드리지 않는다
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
