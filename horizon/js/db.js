// Persistance locale : IndexedDB (kv + blobs), repli mémoire/localStorage si indisponible.
const DB = 'horizon';
let dbp;
const mem = new Map();

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no idb'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('blobs'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function run(store, mode, fn) {
  try {
    const d = await open();
    return await new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
    });
  } catch {
    return undefined; // le repli est géré par l'appelant
  }
}

export async function kvGet(k) {
  const v = await run('kv', 'readonly', (s) => s.get(k));
  if (v !== undefined) return v;
  try { const l = localStorage.getItem('hz:' + k); if (l) return JSON.parse(l); } catch {}
  return mem.get('kv:' + k);
}
export async function kvSet(k, v) {
  mem.set('kv:' + k, v);
  const ok = await run('kv', 'readwrite', (s) => s.put(v, k));
  if (ok === undefined) { try { localStorage.setItem('hz:' + k, JSON.stringify(v)); } catch {} }
}
export async function blobGet(k) { return (await run('blobs', 'readonly', (s) => s.get(k))) ?? mem.get('b:' + k); }
export async function blobSet(k, v) { mem.set('b:' + k, v); await run('blobs', 'readwrite', (s) => s.put(v, k)); }
export async function blobDel(k) { mem.delete('b:' + k); await run('blobs', 'readwrite', (s) => s.delete(k)); }
export async function blobKeys() {
  const k = await run('blobs', 'readonly', (s) => s.getAllKeys());
  return k ?? [...mem.keys()].filter((x) => x.startsWith('b:')).map((x) => x.slice(2));
}
