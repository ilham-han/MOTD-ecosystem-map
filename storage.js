/*
 * MOTD Ecosystem Map — local storage for projects, maps and images
 *
 * Everything is stored as flat records with the same shape that cloud sync uses:
 *   { id, kind: "project" | "map" | "image", projectId?, name?, data, createdAt, updatedAt,
 *     deleted, dirty?, pristine? }
 *   - project: data = {}                      (one worldbuilding project, the "folder")
 *   - map:     data = { organisms, links, view } and projectId points at its project
 *   - image:   data = { src }                 (a compressed data URL, referenced by organisms)
 *   - dirty:    changed locally and not yet sent to the cloud
 *   - pristine: auto-created starter content that should not be uploaded until edited
 *
 * Records live in IndexedDB, which holds far more than localStorage (~5 MB). If IndexedDB is
 * unavailable (some privacy modes), the store falls back to localStorage with the smaller limit.
 */
const ProjectStore = (() => {
  const DB_NAME = "motd-ecosystem-map";
  const DB_VERSION = 2;
  const STORE = "records";
  const LEGACY_STORE = "projects"; // version 1: one record per project with organisms inline
  const FALLBACK_KEY = "motd-records";
  const LEGACY_FALLBACK_KEY = "motd-projects";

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
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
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

  function run(db, storeName, mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch (error) {
      return {};
    }
  }

  async function getAll() {
    const db = await openDb();
    if (!db) return Object.values(readJson(FALLBACK_KEY));
    return (await run(db, STORE, "readonly", (store) => store.getAll())) || [];
  }

  async function putMany(list) {
    if (!list.length) return;
    const db = await openDb();
    if (!db) {
      const all = readJson(FALLBACK_KEY);
      list.forEach((record) => {
        all[record.id] = record;
      });
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(all));
      return;
    }
    await run(db, STORE, "readwrite", (store) => {
      list.forEach((record) => store.put(record));
      return null;
    });
  }

  async function removeMany(ids) {
    if (!ids.length) return;
    const db = await openDb();
    if (!db) {
      const all = readJson(FALLBACK_KEY);
      ids.forEach((id) => delete all[id]);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(all));
      return;
    }
    await run(db, STORE, "readwrite", (store) => {
      ids.forEach((id) => store.delete(id));
      return null;
    });
  }

  // Projects saved by the previous version (one record per project, organisms inline).
  async function getLegacyProjects() {
    const db = await openDb();
    if (db && db.objectStoreNames.contains(LEGACY_STORE)) {
      return (await run(db, LEGACY_STORE, "readonly", (store) => store.getAll())) || [];
    }
    return Object.values(readJson(LEGACY_FALLBACK_KEY));
  }

  async function clearLegacyProjects() {
    const db = await openDb();
    if (db && db.objectStoreNames.contains(LEGACY_STORE)) {
      await run(db, LEGACY_STORE, "readwrite", (store) => store.clear());
    }
    try {
      localStorage.removeItem(LEGACY_FALLBACK_KEY);
    } catch (error) {
      // Nothing to clean up.
    }
  }

  return {
    getAll,
    putMany,
    removeMany,
    getLegacyProjects,
    clearLegacyProjects,
    getBackend: () => backend,
  };
})();
