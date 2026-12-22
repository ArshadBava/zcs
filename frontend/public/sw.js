// Pass-through worker: no caching, so students always get fresh content.
self.addEventListener('fetch', () => {});
