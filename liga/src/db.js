// IndexedDB: normalisierte Speicher, die über IDs verknüpft sind. Alle Schreibvorgänge einer
// Aktion laufen in einer Transaktion: entweder wird alles gespeichert oder nichts.
const NAME = 'kart-liga';
const VERSION = 1;
export const STORES = ['meta', 'players', 'modes', 'seasons', 'tournaments', 'races'];

let db;

export function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const s of STORES) d.createObjectStore(s, { keyPath: 'id' });
      const races = req.transaction.objectStore('races');
      races.createIndex('seq', 'seq', { unique: true });          // verhindert doppelte Rennen
      races.createIndex('slot', 'slot', { unique: true });        // "Turnier:Rennnummer", fehlt bei Einzelrennen
      races.createIndex('modeId', 'modeId');
      races.createIndex('trackId', 'trackId');
      races.createIndex('seasonId', 'seasonId');
      req.transaction.objectStore('tournaments').createIndex('modeId', 'modeId');
    };
    req.onsuccess = () => {
      db = req.result;
      db.onversionchange = () => db.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Die Liga ist in einem anderen Tab mit einer älteren Version geöffnet. Schließe ihn und lade neu.'));
  });
}

export function readAll() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES);
    const out = {};
    for (const s of STORES) tx.objectStore(s).getAll().onsuccess = e => { out[s] = e.target.result; };
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
  });
}

/** ops: [[store, 'put' | 'add' | 'delete' | 'clear', value]] */
export function commit(ops) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...new Set(ops.map(o => o[0]))], 'readwrite');
    let failed = null;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failed ?? tx.error ?? new Error('Speichern abgebrochen.'));
    try {
      for (const [store, op, value] of ops) tx.objectStore(store)[op](...(op === 'clear' ? [] : [value]));
    } catch (e) { failed = e; tx.abort(); }
  });
}
