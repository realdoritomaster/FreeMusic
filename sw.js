// Throwaway test service worker: offline shell, stored test tracks with Range support,
// and the "sealed package" (no-cors) check against YouTube.
const SHELL = 'shell-v2';
const TRACKS = 'tracks-v1';
const SHELL_FILES = ['./', 'index.html', 'app.js', 'manifest.json', 'icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  if (/\/tracks\/track-\d+\.wav$/.test(url.pathname)) {
    e.respondWith(serveTrack(e.request));
    return;
  }
  // Network first for the shell, cache as the offline fallback.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

async function serveTrack(req) {
  const cache = await caches.open(TRACKS);
  const stored = await cache.match(new URL(req.url).pathname);
  if (!stored) return new Response('track not stored', { status: 404 });
  const buf = await stored.arrayBuffer();
  const size = buf.byteLength;
  const range = req.headers.get('range');
  const base = { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes' };
  if (!range) {
    return new Response(buf, { status: 200, headers: { ...base, 'Content-Length': String(size) } });
  }
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start;
  let end;
  if (!m || (m[1] === '' && m[2] === '')) {
    start = 0; end = size - 1;
  } else if (m[1] === '') {
    start = Math.max(0, size - Number(m[2])); end = size - 1;
  } else {
    start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { ...base, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` },
  });
}

self.addEventListener('message', async (e) => {
  if (!e.data || e.data.type !== 'sw-youtube-check') return;
  const out = {};
  const body = JSON.stringify(e.data.playerBody);
  // A normal (readable) request from the service worker.
  try {
    const r = await fetch(e.data.playerUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    out.readable = `answered: HTTP ${r.status}, ${(await r.text()).length} chars readable`;
  } catch (err) {
    out.readable = `blocked: ${err && err.message ? err.message : err}`;
  }
  // The sealed-package (no-cors) request.
  try {
    const r = await fetch(e.data.playerUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body });
    const text = await r.text();
    out.sealed = `type=${r.type}, status=${r.status}, readable chars=${text.length}`;
  } catch (err) {
    out.sealed = `failed: ${err && err.message ? err.message : err}`;
  }
  e.source.postMessage({ type: 'sw-youtube-result', out });
});
