/*
 * MOTD Ecosystem Map — project storage
 *
 * Every project (world) is one record: { id, name, createdAt, updatedAt, version, organisms, links, view }.
 * Records live in IndexedDB, which can hold far more than localStorage (~5 MB), so several worlds
 * with creature images fit. If IndexedDB is unavailable (some privacy modes or file:// setups),
 * the store falls back to localStorage so the app still works, with the smaller size limit.
 *
 * Storage is per browser and per site address: projects do not follow the user to another
 * browser or domain. Export JSON is the way to move or back up a world.
 */
const ProjectStore = (() => {
  const DB_NAME = "motd-ecosystem-map";
  const DB_VERSION = 1;
  const STORE = "projects";
  const FALLBACK_KEY = "motd-projects";

  let dbPromise = null;
  let backend = "unknown";

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve) => {
        let request;
        try {
          if (!window.indexedDB) return resolve(null);
          request = window.indexedDB.open(DB_NAME, DB_VERSION);
        } catch (error) {
          return resolve(null);
        }
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) {
            request.result.createObjectStore(STORE, { keyPath: "id" });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      }).then((db) => {
        backend = db ? "indexedDB" : "localStorage";
        return db;
      });
    }
    return dbPromise;
  }

  function run(db, mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function readFallback() {
    try {
      return JSON.parse(localStorage.getItem(FALLBACK_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeFallback(records) {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(records));
  }

  async function getAll() {
    const db = await openDb();
    if (!db) return Object.values(readFallback());
    return (await run(db, "readonly", (store) => store.getAll())) || [];
  }

  async function put(record) {
    const db = await openDb();
    if (!db) {
      const records = readFallback();
      records[record.id] = record;
      writeFallback(records);
      return;
    }
    await run(db, "readwrite", (store) => store.put(record));
  }

  async function remove(id) {
    const db = await openDb();
    if (!db) {
      const records = readFallback();
      delete records[id];
      writeFallback(records);
      return;
    }
    await run(db, "readwrite", (store) => store.delete(id));
  }

  return {
    getAll,
    put,
    remove,
    getBackend: () => backend,
  };
})();
