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
 * Sign-in is by email and password of an account the owner created in the Supabase dashboard.
 * When the session ends without the user signing out (for example a renewal the server refused),
 * the reason is kept so the sync dialog can explain it.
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
  const AUTH_PROBLEM_KEY = "motd-sync-auth-problem";
  const SIGNED_OUT_KEY = "motd-sync-signed-out";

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
  let paused = false;
  let signingOut = false;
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
      signedOutNote: session ? null : readJson(SIGNED_OUT_KEY),
    };
  }

  function readJson(key) {
    try {
      return JSON.parse(safeGet(key)) || null;
    } catch (error) {
      return null;
    }
  }

  // Remembers why the server refused to renew the session (error code such as
  // refresh_token_already_used), to explain an automatic sign-out afterwards.
  async function authFetch(input, init) {
    const response = await fetch(input, init);
    const url = typeof input === "string" ? input : input.url || String(input);
    if (!response.ok && url.includes("/auth/v1/token") && url.includes("grant_type=refresh_token")) {
      let code = String(response.status);
      try {
        const body = await response.clone().json();
        code = body.error_code || body.code || code;
      } catch (error) {
        // keep the status code
      }
      safeSet(AUTH_PROBLEM_KEY, JSON.stringify({ code: String(code), at: Date.now() }));
    }
    return response;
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
    // A session saved by an earlier visit: if it cannot be renewed on load, that is an automatic sign-out too.
    let hadSession = Boolean(safeGet("motd-sync-auth"));
    try {
      await loadLibrary();
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: "motd-sync-auth",
        },
        global: { fetch: authFetch },
      });
      if (paused) client.auth.stopAutoRefresh();
    } catch (error) {
      setStatus("error", error);
      return;
    }

    client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_OUT" && (session || hadSession) && !signingOut) {
        const problem = readJson(AUTH_PROBLEM_KEY);
        const recent = problem && Date.now() - problem.at < 10 * 60 * 1000;
        safeSet(SIGNED_OUT_KEY, JSON.stringify({ at: Date.now(), code: recent ? problem.code : "" }));
      }
      hadSession = false;
      session = nextSession;
      // Supabase advises not to call other client methods inside this callback directly.
      setTimeout(() => {
        if (session) {
          handleUser(session.user);
          if (!paused) syncNow();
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

  // The app has no sign-up: only accounts the owner created in Supabase can sign in.
  async function signIn(email, password) {
    if (!client) throw new Error("Sync is not set up");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    session = data.session;
    safeSet(SIGNED_OUT_KEY, "");
    safeSet(AUTH_PROBLEM_KEY, "");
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
    signingOut = true;
    try {
      await client.auth.signOut({ scope: "local" });
    } finally {
      signingOut = false;
    }
    session = null;
    safeSet(SIGNED_OUT_KEY, "");
    setStatus("signedOut");
  }

  // Another tab took over: stop syncing and stop renewing the session here, so only one tab
  // renews it. Waits for a sync that is already running.
  async function pause() {
    paused = true;
    clearTimeout(timer);
    if (client) client.auth.stopAutoRefresh();
    if (currentRun) await currentRun.catch(() => {});
  }

  function schedule(delay = AUTO_SYNC_DELAY_MS) {
    if (!client || !session || paused) return;
    if (status !== "syncing") setStatus(navigator.onLine === false ? "offline" : "pending");
    clearTimeout(timer);
    timer = setTimeout(syncNow, delay);
  }

  function syncNow() {
    if (!client || !session || paused) return Promise.resolve();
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
      // The trash date travels inside data, so the database table needs no extra column.
      data: record.deleted ? null : record.trashedAt ? { ...(record.data || {}), trashedAt: record.trashedAt } : record.data,
      deleted: Boolean(record.deleted),
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    };
  }

  function fromRow(row) {
    let data = row.data;
    let trashedAt;
    if (data && typeof data === "object" && !Array.isArray(data) && data.trashedAt) {
      ({ trashedAt, ...data } = data);
    }
    return {
      id: row.id,
      kind: row.kind,
      projectId: row.project_id || undefined,
      name: row.name ?? undefined,
      trashedAt: Number(trashedAt) || undefined,
      data,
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
    signIn,
    signOut,
    syncNow,
    schedule,
    pause,
  };
})();
