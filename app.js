// Throwaway test page logic. Plain script, no build step.
(() => {
  const $ = (id) => document.getElementById(id);
  const LOG_KEY = 'stash-test-log';
  const TRACK_COUNT = 3;
  const TRACK_SECONDS = 45;
  const PLAYER_URL = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';
  const PLAYER_BODY = {
    videoId: 'kJQP7kiw5Fk',
    context: { client: { clientName: 'VISIONOS', clientVersion: '1.02', hl: 'en' } },
  };

  const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('mode').textContent = standalone ? 'Home Screen app' : 'Safari tab';

  // ---------- log ----------
  let log = [];
  try { log = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch { log = []; }
  const stamp = () => new Date().toISOString().slice(11, 19);
  function add(msg) {
    const line = `${stamp()} [${document.hidden ? 'hidden' : 'visible'}] ${msg}`;
    log.push(line);
    if (log.length > 400) log = log.slice(-400);
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
    $('log').textContent = log.join('\n');
  }
  $('log').textContent = log.join('\n');
  add(`page opened as ${standalone ? 'home-screen app' : 'Safari tab'}; ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')}`);
  document.addEventListener('visibilitychange', () => add(`visibility -> ${document.visibilityState}`));
  window.addEventListener('pagehide', () => add('pagehide'));

  // ---------- service worker ----------
  let swReady = null;
  if ('serviceWorker' in navigator) {
    swReady = navigator.serviceWorker.register('sw.js', { scope: './' })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => { add('service worker ready'); return reg; })
      .catch((err) => { add(`service worker failed: ${err.message}`); return null; });
  } else {
    add('no service worker support');
  }

  // ---------- 1. network checks ----------
  $('net').addEventListener('click', async () => {
    const res = $('netResult');
    res.className = 'result info';
    res.textContent = 'Checking…';
    const lines = [];
    try {
      const r = await fetch(PLAYER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(PLAYER_BODY) });
      lines.push(`Page → YouTube lookup: ANSWERED (HTTP ${r.status}). Unexpected!`);
    } catch (err) {
      lines.push(`Page → YouTube lookup: blocked (${err.message})`);
    }
    try {
      const r = await fetch('https://www.youtube.com/results?search_query=music');
      lines.push(`Page → YouTube search: ANSWERED (HTTP ${r.status}). Unexpected!`);
    } catch (err) {
      lines.push(`Page → YouTube search: blocked (${err.message})`);
    }
    const reg = swReady && (await swReady);
    if (reg && navigator.serviceWorker.controller) {
      const swOut = await new Promise((resolve) => {
        const onMsg = (e) => {
          if (e.data && e.data.type === 'sw-youtube-result') {
            navigator.serviceWorker.removeEventListener('message', onMsg);
            resolve(e.data.out);
          }
        };
        navigator.serviceWorker.addEventListener('message', onMsg);
        navigator.serviceWorker.controller.postMessage({ type: 'sw-youtube-check', playerUrl: PLAYER_URL, playerBody: PLAYER_BODY });
        setTimeout(() => resolve({ readable: 'no answer in 15 s', sealed: 'no answer in 15 s' }), 15000);
      });
      lines.push(`Service worker → YouTube lookup: ${swOut.readable}`);
      lines.push(`Service worker sealed request: ${swOut.sealed}`);
    } else {
      lines.push('Service worker checks: skipped (worker not in control yet, reload the page and try again)');
    }
    const unexpected = lines.some((l) => l.includes('Unexpected') || l.includes('answered:'));
    res.className = `result ${unexpected ? 'bad' : 'ok'}`;
    res.innerHTML = lines.map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>');
    lines.forEach((l) => add(`NET ${l}`));
  });

  // ---------- 2. background playback ----------
  const audio = $('audio');
  let current = 0;
  let playing = false;
  let transitionsHidden = 0;
  let transitionsHiddenOk = 0;
  let pendingHiddenTransition = false;

  function makeWav(trackNo) {
    const rate = 22050;
    const n = rate * TRACK_SECONDS;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    const base = [220, 262, 294][(trackNo - 1) % 3];
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      let s;
      const beepIdx = Math.floor(t / 0.35);
      if (beepIdx < trackNo && t % 0.35 < 0.2) {
        s = 0.35 * Math.sin(2 * Math.PI * 880 * t); // track number as beeps
      } else {
        const trem = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.5 * t);
        s = 0.12 * trem * (Math.sin(2 * Math.PI * base * t) + 0.5 * Math.sin(2 * Math.PI * base * 1.5 * t));
      }
      const fadeOut = Math.min(1, (TRACK_SECONDS - t) / 0.05);
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s * fadeOut)) * 32767, true);
    }
    return buf;
  }

  const trackUrl = (i) => new URL(`tracks/track-${i}.wav`, location.href).pathname;

  $('prep').addEventListener('click', async () => {
    const res = $('audioResult');
    try {
      await swReady;
      const cache = await caches.open('tracks-v1');
      for (let i = 1; i <= TRACK_COUNT; i++) {
        await cache.put(trackUrl(i), new Response(makeWav(i), { headers: { 'Content-Type': 'audio/wav' } }));
      }
      add(`stored ${TRACK_COUNT} test tracks on the phone`);
      res.className = 'result ok';
      res.textContent = navigator.serviceWorker && navigator.serviceWorker.controller
        ? 'Tracks stored. Tap Play, then lock the phone.'
        : 'Tracks stored, but the service worker isn\'t in control yet. Reload the page once, then tap Play.';
      $('play').disabled = false;
    } catch (err) {
      add(`storing tracks failed: ${err.message}`);
      res.className = 'result bad';
      res.textContent = `Couldn't store tracks: ${err.message}`;
    }
  });

  // Tracks persist in the cache, so Play works straight away on later visits (and offline).
  caches.open('tracks-v1').then((c) => c.match(trackUrl(1))).then((r) => { if (r) $('play').disabled = false; });

  function setMeta(i) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Test track ${i}`,
      artist: 'Stash web test',
      album: 'Background check',
      artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
  }

  function load(i) {
    current = i;
    audio.src = trackUrl(i);
    setMeta(i);
    return audio.play().then(
      () => add(`play() ok for track ${i}`),
      (err) => add(`play() REFUSED for track ${i}: ${err.name} ${err.message}`)
    );
  }

  $('play').addEventListener('click', () => {
    audio.hidden = false;
    playing = true;
    transitionsHidden = 0; transitionsHiddenOk = 0;
    $('stop').disabled = false;
    add('--- test started ---');
    load(1);
  });

  $('stop').addEventListener('click', () => {
    playing = false;
    audio.pause();
    add('--- test stopped ---');
    summarize();
  });

  ['play', 'playing', 'pause', 'waiting', 'stalled', 'error'].forEach((ev) => {
    audio.addEventListener(ev, () => {
      let extra = '';
      if (ev === 'error' && audio.error) extra = ` code=${audio.error.code} ${audio.error.message || ''}`;
      add(`audio ${ev} (track ${current}, t=${audio.currentTime.toFixed(1)}s)${extra}`);
      if (ev === 'playing' && pendingHiddenTransition) {
        pendingHiddenTransition = false;
        if (document.hidden) transitionsHiddenOk++;
        add(`next track started ${document.hidden ? 'while locked/hidden: OK' : 'after returning to the app'}`);
      }
    });
  });

  audio.addEventListener('ended', () => {
    add(`audio ended (track ${current})`);
    if (!playing) return;
    if (current < TRACK_COUNT) {
      if (document.hidden) { transitionsHidden++; pendingHiddenTransition = true; }
      load(current + 1);
    } else {
      playing = false;
      add('--- all tracks finished ---');
      summarize();
    }
  });

  if ('mediaSession' in navigator) {
    const h = (action, fn) => { try { navigator.mediaSession.setActionHandler(action, fn); } catch { /* unsupported */ } };
    h('play', () => { add('lock screen: play'); audio.play(); });
    h('pause', () => { add('lock screen: pause'); audio.pause(); });
    h('nexttrack', () => { add('lock screen: next'); if (current < TRACK_COUNT) load(current + 1); });
    h('previoustrack', () => { add('lock screen: previous'); if (current > 1) load(current - 1); });
  }

  function summarize() {
    const msg = `SUMMARY: ${transitionsHiddenOk}/${transitionsHidden} track changes while locked started playing`;
    add(msg);
    $('audioResult').className = `result ${transitionsHidden > 0 && transitionsHiddenOk === transitionsHidden ? 'ok' : 'info'}`;
    $('audioResult').textContent = msg;
  }

  // ---------- results ----------
  $('copy').addEventListener('click', async () => {
    const text = log.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('copyResult').textContent = 'Copied. Paste it to Claude.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('log'));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      $('copyResult').textContent = 'Couldn\'t copy automatically. The log is selected: tap Copy.';
    }
  });
  $('clear').addEventListener('click', () => {
    log = []; localStorage.removeItem(LOG_KEY); $('log').textContent = '';
  });
})();
