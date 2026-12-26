// One file holding lessons, their PDFs, photos, video and sound.
// Layout: 'MNB1', length of the list (4 bytes), the list as JSON, then the files end to end.
import * as store from './store.js';

export async function makeBackup(lessons) {
  const list = { made: Date.now(), lessons: [], stamps: await store.stamps() }, data = [];
  for (const lesson of lessons) {
    const files = await store.filesOf(lesson.id);
    list.lessons.push({ lesson, pages: await store.getPages(lesson), words: await store.allWords(lesson.id), files: files.map(({ data: d, ...rest }) => ({ ...rest, size: d.byteLength })) });
    // A Blob lets the browser keep large videos out of memory.
    for (const f of files) data.push(new Blob([f.data]));
  }
  const head = new TextEncoder().encode(JSON.stringify(list));
  return new Blob(['MNB1', new Uint32Array([head.length]), head, ...data], { type: 'application/octet-stream' });
}

/** Adds what the file holds. A lesson already here is replaced only by a newer copy. */
export async function restoreBackup(blob) {
  const start = await blob.slice(0, 8).arrayBuffer();
  if (new TextDecoder().decode(start.slice(0, 4)) !== 'MNB1') throw new Error('This is not a Maths Notes backup.');
  const n = new Uint32Array(start.slice(4))[0];
  const list = JSON.parse(await blob.slice(8, 8 + n).text());
  const here = new Map((await store.allLessons()).map(l => [l.id, l]));
  let at = 8 + n, added = 0, kept = 0;
  for (const { lesson, pages, files, words } of list.lessons) {
    const skip = here.has(lesson.id) && !here.get(lesson.id).deleted && here.get(lesson.id).updated >= lesson.updated;
    for (const { size, ...f } of files) {
      if (!skip) {
        const data = await blob.slice(at, at + size).arrayBuffer();
        if (data.byteLength !== size) throw new Error('The backup file is incomplete.');
        await store.putFile({ ...f, data });
      }
      at += size;
    }
    if (skip) { kept++; continue; }
    const old = here.get(lesson.id)?.order.filter(id => !lesson.order.includes(id)) ?? [];
    await store.saveLesson(lesson, pages, old);
    for (const [k, w] of words ?? []) await store.putWords(k, w);
    added++;
  }
  for (const s of list.stamps ?? []) await store.putStamp(s);
  return { added, kept };
}
