// Keeps a copy of the app on the device so it opens with no internet.
const CACHE = 'maths-notes-20';
const READER = 'recogniser-7'; // the same as STORE in js/reader.js
const FILES = ['./', 'index.html', 'class.html', 'style.css', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png',
  ...['pdf.min.js', 'pdf.worker.min.js', 'wasm/jbig2.wasm', 'wasm/openjpeg.wasm', 'wasm/qcms_bg.wasm'].map(f => `vendor/pdfjs/${f}`),
  ...['FoxitDingbats.pfb', 'FoxitFixed.pfb', 'FoxitFixedBold.pfb', 'FoxitFixedBoldItalic.pfb', 'FoxitFixedItalic.pfb', 'FoxitSerif.pfb',
    'FoxitSerifBold.pfb', 'FoxitSerifBoldItalic.pfb', 'FoxitSerifItalic.pfb', 'FoxitSymbol.pfb', 'LiberationSans-Bold.ttf',
    'LiberationSans-BoldItalic.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-Regular.ttf'].map(f => `vendor/pdfjs/fonts/${f}`),
  ...['main', 'canvas', 'geometry', 'shapes', 'graph', 'charts', 'formula', 'store', 'ui', 'items', 'assets', 'instruments', 'lessons', 'library', 'media', 'export', 'backup', 'equation', 'reader', 'paper', 'dock', 'copies', 'extras', 'analyse', 'values', 'calc', 'hand', 'pad', 'check', 'questions', 'questions-bank', 'questions-kit', 'questions-89', 'questions-fet', 'questions-fs', 'formulas', 'maths-kit', 'maths-chance', 'maths-mat', 'dice', 'coins', 'spinner', 'tree', 'venn', 'tiles', 'fractionbars', 'solids', 'viewport', 'dark', 'zoomwin', 'templates', 'overview', 'link', 'cast', 'class'].map(f => `js/${f}.js`),
  ...['maths.js', 'editor.js', 'screens.js', 'calculator.css', 'lexend-latin-400-normal.woff2', 'lexend-latin-700-normal.woff2', ...[500, 600, 700].map(w => `barlow-semi-condensed-latin-${w}-normal.woff2`)].map(f => `js/calculator/${f}`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('maths-notes-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Always open from the saved copy, so slow internet never delays starting.
// A new version is fetched when CACHE changes, and shows the next time the app opens.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // The handwriting reader has a cache of its own, filled by js/reader.js.
  // An older copy is only used when there is no internet and the new one is not complete yet.
  if (e.request.url.includes('/js/recognise/')) {
    e.respondWith(caches.open(READER).then(c => c.match(e.request))
      .then(r => r || fetch(e.request, { cache: 'no-cache' }).catch(async err => { const old = await caches.match(e.request); if (old) return old; throw err; })));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c =>
    (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
