/* Offline support. vite.config.ts fills in the version and the file list at build time. */
const SHELL = 'resume-studio-shell-__VERSION__';
/** File names contain a content hash, so a stored copy never becomes outdated. */
const ASSETS = 'resume-studio-assets';
// shortcut: fonts of earlier versions stay in ASSETS; clear unused entries here if font packages change often.
const FILES = ['__SHELL__'];
const FONTS = ['__FONTS__'];

self.addEventListener('install', (event) => {
  event.waitUntil(install());
});

async function install() {
  const shell = await caches.open(SHELL);
  await shell.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
  // Fonts are shared between versions, so an update only downloads new ones.
  const assets = await caches.open(ASSETS);
  const stored = await Promise.all(FONTS.map((f) => assets.match(f, MATCH)));
  await assets.addAll(FONTS.filter((_, i) => !stored[i]));
}

self.addEventListener('activate', (event) => {
  // Other applications on the same origin may have caches too, so only ours are removed.
  const old = (key) => key.startsWith('resume-studio-shell-') && key !== SHELL;
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(old).map((k) => caches.delete(k))))
      // Lets the first visit keep other fonts it uses, not only later visits.
      .then(() => self.clients.claim()),
  );
});

/** The page asks for this after the person agrees to reload, so an update never interrupts editing. */
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(respond(request));
});

/** Servers may answer with `Vary: Origin`, which would hide stored files from font and module requests. */
const MATCH = { ignoreSearch: true, ignoreVary: true };

async function respond(request) {
  const shell = await caches.open(SHELL);
  const stored = await shell.match(request.mode === 'navigate' ? './' : request, MATCH);
  if (stored) return stored;
  const assets = await caches.open(ASSETS);
  const kept = await assets.match(request, MATCH);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok && request.url.includes('/assets/')) await assets.put(request, response.clone());
  return response;
}
