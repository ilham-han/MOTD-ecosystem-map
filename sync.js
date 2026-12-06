/*
 * MOTD Ecosystem Map — cloud sync with Supabase
 *
 * Off unless sync-config.js has a Supabase URL and publishable key (see SYNC_SETUP.md).
 * The app keeps working fully offline; this module copies records between the browser store
 * and the `motd_records` table:
 *   1. pull: fetch rows changed on the server since the last pull (with a safety overlap),
 *      and let the app keep whichever copy has the newer `updatedAt` (last write wins).
 *   2. push: upsert every local record marked dirty. A database trigger ignores an upload
 *      that is older than the row already stored, so a slow device cannot overwrite newer work.
 * Sign-in is by email (6-digit code or magic link), without passwords.
 */
const CloudSync = (() => {
  const config = window.MOTD_SYNC_CONFIG || {};
  const TABLE = "motd_records";
  const LIBRARY_URL = "./vendor/supabase.js";
  const PULL_PAGE_SIZE = 100;
  const PUSH_BATCH_BYTES = 1500000;
  const PULL_OVERLAP_MS = 60000;
  const AUTO_SYNC_DELAY_MS = 3000;
  const INTERVAL_MS = 60000;
  const LAST_USER_KEY = "motd-sync-last-user";
  const LAST_SYNC_KEY = "motd-sync-last-time";

  let client = null;
  let session = null;
  let hooks = null;
  let running = false;
  let runAgain = false;
  let currentRun = null;
  let timer = null;
  let status = "off";
  let lastError = "";
  let lastSyncedAt = Number(safeGet(LAST_SYNC_KEY)) || 0;
  const listeners = [];

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      // Sync still works; it only forgets this value.
    }
  }

  function isConfigured() {
    return Boolean(config.supabaseUrl && config.supabaseKey);
  }

  function setStatus(next, error) {
    status = next;
    lastError = error ? String(error.message || error) : status === "error" ? lastError : "";
    listeners.forEach((listener) => listener(getState()));
  }

  function getState() {
    return {
      configured: isConfigured(),
      status,
      email: session?.user?.email || "",
      signedIn: Boolean(session),
      lastSyncedAt,
      error: lastError,
    };
  }

  function onChange(listener) {
    listeners.push(listener);
  }

  function loadLibrary() {
    if (window.supabase?.createClient) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = LIBRARY_URL;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Could not load the sync library"));
      document.head.appendChild(script);
    });
  }

  async function init(appHooks) {
    hooks = appHooks;
    if (!isConfigured()) {
      setStatus("off");
      return;
    }
    try {
      await loadLibrary();
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
          storageKey: "motd-sync-auth",
        },
      });
    } catch (error) {
      setStatus("error", error);
      return;
    }

    client.auth.onAuthStateChange((event, nextSession) => {
      session = nextSession;
      // Supabase advises not to call other client methods inside this callback directly.
      setTimeout(() => {
        if (session) {
          handleUser(session.user);
          syncNow();
        } else {
          setStatus("signedOut");
        }
      }, 0);
    });

    const { data } = await client.auth.getSession();
    session = data.session;
    if (!session) setStatus("signedOut");

    window.addEventListener("online", () => schedule(500));
    window.addEventListener("offline", () => session && setStatus("offline"));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") schedule(500);
    });
    setInterval(() => {
      if (document.visibilityState === "visible") syncNow();
    }, INTERVAL_MS);
  }

  // If a different account signs in on this device, upload everything stored here to it.
  function handleUser(user) {
    const previous = safeGet(LAST_USER_KEY);
    if (previous && previous !== user.id) hooks.markAllDirty();
    safeSet(LAST_USER_KEY, user.id);
  }

  function redirectUrl() {
    return /^https?:$/.test(window.location.protocol) ? window.location.origin + window.location.pathname : undefined;
  }

  async function sendLoginEmail(email) {
    if (!client) throw new Error("Sync is not set up");
    const { error } = await client.auth.signInWithOtp({
      email,
      // Only accounts the owner created in Supabase can sign in; nobody can register here.
      options: { shouldCreateUser: false, emailRedirectTo: redirectUrl() },
    });
    if (error) throw error;
  }

  async function verifyCode(email, code) {
    if (!client) throw new Error("Sync is not set up");
    const { data, error } = await client.auth.verifyOtp({ email, token: code.trim(), type: "email" });
    if (error) throw error;
    session = data.session;
  }

  async function signOut() {
    if (!client) return;
    // Upload changes that are still waiting, so they are not left out of this account.
    if (session && navigator.onLine !== false) {
      if (currentRun) await currentRun;
      if (hooks.getPending().length) await syncNow();
    }
    clearTimeout(timer);
    // "local" signs out this device only; projects stay saved in this browser.
    await client.auth.signOut({ scope: "local" });
    session = null;
    setStatus("signedOut");
  }

  function schedule(delay = AUTO_SYNC_DELAY_MS) {
    if (!client || !session) return;
    if (status !== "syncing") setStatus(navigator.onLine === false ? "offline" : "pending");
    clearTimeout(timer);
    timer = setTimeout(syncNow, delay);
  }

  function syncNow() {
    if (!client || !session) return Promise.resolve();
    clearTimeout(timer);
    if (running) {
      runAgain = true;
      return currentRun;
    }
    if (navigator.onLine === false) {
      setStatus("offline");
      return Promise.resolve();
    }
    running = true;
    setStatus("syncing");
    currentRun = (async () => {
      try {
        await pull();
        await push();
        lastSyncedAt = Date.now();
        safeSet(LAST_SYNC_KEY, String(lastSyncedAt));
        setStatus(hooks.getPending().length ? "pending" : "synced");
      } catch (error) {
        console.error("Sync failed", error);
        const offline = navigator.onLine === false || error instanceof TypeError;
        setStatus(offline ? "offline" : "error", error);
      } finally {
        running = false;
        currentRun = null;
        if (runAgain) {
          runAgain = false;
          schedule(500);
        }
      }
    })();
    return currentRun;
  }

  function cursorKey() {
    return `motd-sync-cursor:${session.user.id}`;
  }

  async function pull() {
    const cursor = safeGet(cursorKey()) || "1970-01-01T00:00:00.000Z";
    // Re-read a short window before the cursor: rows committed slightly out of order are not missed.
    // Postgres returns microseconds; trim to milliseconds so every browser can parse the time.
    const cursorTime = new Date(cursor.replace(/(\.\d{3})\d+/, "$1")).getTime() || 0;
    const since = new Date(cursorTime - PULL_OVERLAP_MS).toISOString();
    let newest = cursor;
    for (let offset = 0; ; offset += PULL_PAGE_SIZE) {
      const { data, error } = await client
        .from(TABLE)
        .select("*")
        .eq("user_id", session.user.id)
        .gt("server_updated_at", since)
        .order("server_updated_at", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + PULL_PAGE_SIZE - 1);
      if (error) throw error;
      if (data.length) {
        await hooks.applyRemote(data.map(fromRow));
        data.forEach((row) => {
          if (row.server_updated_at > newest) newest = row.server_updated_at;
        });
      }
      if (data.length < PULL_PAGE_SIZE) break;
    }
    safeSet(cursorKey(), newest);
  }

  async function push() {
    const order = { image: 0, project: 1, map: 2 };
    const pending = hooks.getPending().sort((a, b) => order[a.kind] - order[b.kind]);
    let batch = [];
    let size = 0;
    for (const record of pending) {
      const row = toRow(record);
      const rowSize = JSON.stringify(row).length;
      if (batch.length && size + rowSize > PUSH_BATCH_BYTES) {
        await upload(batch);
        batch = [];
        size = 0;
      }
      batch.push({ row, id: record.id, updatedAt: record.updatedAt });
      size += rowSize;
    }
    if (batch.length) await upload(batch);
  }

  async function upload(batch) {
    const { error } = await client.from(TABLE).upsert(
      batch.map((item) => item.row),
      { onConflict: "user_id,id" },
    );
    if (error) throw error;
    await hooks.markPushed(batch.map(({ id, updatedAt }) => ({ id, updatedAt })));
  }

  function toRow(record) {
    return {
      user_id: session.user.id,
      id: record.id,
      kind: record.kind,
      project_id: record.projectId || null,
      name: record.name ?? null,
      data: record.deleted ? null : record.data,
      deleted: Boolean(record.deleted),
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    };
  }

  function fromRow(row) {
    return {
      id: row.id,
      kind: row.kind,
      projectId: row.project_id || undefined,
      name: row.name ?? undefined,
      data: row.data,
      deleted: Boolean(row.deleted),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  return {
    init,
    isConfigured,
    getState,
    onChange,
    sendLoginEmail,
    verifyCode,
    signOut,
    syncNow,
    schedule,
  };
})();
