// Everything saved on the device (IndexedDB).
//   lessons: { id, cls, topic, title, date, made, updated, order:[page ids], shared:{page id: print}, recordings:[…],
//              deleted: time, if thrown away; template: true, if it is one }
//   pages:   'lesson id/page id' → page
//   words:   'lesson id/page id' → { print, index } for searching handwriting
//   files:   { id, lesson, type, name, data: ArrayBuffer } (PDFs, photos, video, sound)
//   stamps:  { id, items }
const open = new Promise((ok, no) => {
  const r = indexedDB.open('maths-notes', 3);
  r.onupgradeneeded = () => {
    const have = r.result.objectStoreNames;
    if (!have.contains('pages')) r.result.createObjectStore('pages');
    if (!have.contains('words')) r.result.createObjectStore('words');
    for (const s of ['lessons', 'files', 'stamps']) if (!have.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
  };
  r.onsuccess = () => {
    // Lets a newer version of the app, open elsewhere, upgrade the storage.
    r.result.onversionchange = () => r.result.close();
    ok(r.result);
  };
  r.onerror = () => no(r.error);
});
open.catch(() => {});

async function run(stores, mode, action) {
  const tx = (await open).transaction(stores, mode);
  const out = action(...[].concat(stores).map(s => tx.objectStore(s)));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(Array.isArray(out) ? out.map(r => r.result) : out?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const under = id => IDBKeyRange.bound(id + '/', id + '0'); // every page key of one lesson

/** Every lesson, with templates and recently deleted ones. */
export const allLessons = () => run('lessons', 'readonly', s => s.getAll());
export const lessons = async () => (await allLessons()).filter(l => !l.deleted && !l.template);
export const putLesson = l => run('lessons', 'readwrite', s => s.put(l));
export const getFile = id => run('files', 'readonly', s => s.get(id));
export const putFile = f => run('files', 'readwrite', s => s.put(f));
// The last thing copied is kept with the stamps, under a name of its own.
export const stamps = async () => (await run('stamps', 'readonly', s => s.getAll())).filter(s => s.id !== 'clip');
export const getClip = async () => (await run('stamps', 'readonly', s => s.get('clip')))?.what;
export const putClip = what => run('stamps', 'readwrite', t => t.put({ id: 'clip', what }));
export const putStamp = s => run('stamps', 'readwrite', t => t.put(s));
export const dropStamp = id => run('stamps', 'readwrite', t => t.delete(id));

export async function getPages(lesson) {
  const got = await run('pages', 'readonly', s => lesson.order.map(id => s.get(`${lesson.id}/${id}`)));
  return got.filter(Boolean);
}
/** Save a lesson's record together with only the pages that changed. */
export const saveLesson = (lesson, changed = [], gone = []) => run(['lessons', 'pages'], 'readwrite', (l, p) => {
  l.put(lesson);
  for (const page of changed) p.put(page, `${lesson.id}/${page.id}`);
  for (const id of gone) p.delete(`${lesson.id}/${id}`);
});

export const getWords = key => run('words', 'readonly', s => s.get(key));
export const putWords = (key, w) => run('words', 'readwrite', s => s.put(w, key));
/** Every page's words, or one lesson's: [[key, { print, index }], …] */
export async function allWords(lessonId) {
  const range = lessonId && under(lessonId);
  const [keys, values] = await run('words', 'readonly', s => [s.getAllKeys(range), s.getAll(range)]);
  return keys.map((k, i) => [k, values[i]]);
}

export async function filesOf(lessonId) {
  const all = [];
  await run('files', 'readonly', s => {
    s.openCursor().onsuccess = e => {
      const c = e.target.result;
      if (!c) return;
      if (c.value.lesson === lessonId) all.push(c.value);
      c.continue();
    };
  });
  return all;
}
export const dropLesson = id => run(['lessons', 'pages', 'words', 'files'], 'readwrite', (l, p, w, f) => {
  l.delete(id); p.delete(under(id)); w.delete(under(id));
  f.openCursor().onsuccess = e => {
    const c = e.target.result;
    if (!c) return;
    if (c.value.lesson === id) c.delete();
    c.continue();
  };
});

/** The first test version kept one unnamed page set. Returns it once, then forgets it. */
export async function takeOldPages() {
  const old = await run('pages', 'readonly', s => s.get('test'));
  return old?.pages ?? null;
}
export const forgetOldPages = () => run('pages', 'readwrite', s => s.delete('test'));
