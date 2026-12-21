/* NurseLab — IndexedDB (오디오 저장) */
(function () {
  'use strict';
  const DB_NAME = 'nurselab-db';
  const DB_VERSION = 1;
  const STORE = 'audio';
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB 미지원')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB 열기 실패'));
    });
    return dbPromise;
  }

  function tx(mode, fn) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let out;
      try { out = fn(store); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error || new Error('저장 실패'));
      t.onabort = () => reject(t.error || new Error('저장 중단'));
    }));
  }

  window.NLDB = {
    putAudio(rec) { return tx('readwrite', s => s.put(rec)); },
    getAudio(id) { return tx('readonly', s => s.get(id)); },
    deleteAudio(id) { return tx('readwrite', s => s.delete(id)); },
    clearAudio() { return tx('readwrite', s => s.clear()); },
    getAllAudio() { return tx('readonly', s => s.getAll()); }
  };
})();
