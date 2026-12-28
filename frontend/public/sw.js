// 아주 단순한 오프라인 캐시: 한 번 열었던 화면 파일을 저장해 두고, 다음 실행 때 먼저 보여줍니다.
// (3초 안에 열리기 목표용. 1차 초안이라 캐시 전략은 단순합니다.)
const CACHE = 'hm-beta-v1'
self.addEventListener('install', (e) => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(e.request)
      const net = fetch(e.request)
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res })
        .catch(() => hit)
      return hit || net
    })
  )
})
