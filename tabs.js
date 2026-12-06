/*
 * MOTD Ecosystem Map — one active tab
 *
 * Only one browser tab edits and syncs at a time. When the app opens in another tab, the older tab
 * saves its work, stops syncing and offers "Use in this tab" (which reloads it and takes over).
 * Without this, two tabs keep separate copies of the data and overwrite each other, and both renew
 * the same sync sign-in, which the server can treat as token reuse and end the session.
 *
 * Browsers without BroadcastChannel skip the guard and behave as before.
 */
const TabGuard = (() => {
  const CHANNEL = "motd-active-tab";
  const ACTIVE_KEY = "motd-active-tab";
  const ACK_WAIT_MS = 150; // an open tab answers "busy" almost at once
  const RELEASE_WAIT_MS = 3000; // then it saves and answers "released"
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  let channel = null;
  let active = true;
  let handlers = null;

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      // Without storage the BroadcastChannel handshake still works.
    }
  }

  function activeId() {
    try {
      return localStorage.getItem(ACTIVE_KEY);
    } catch (error) {
      return id;
    }
  }

  async function stepBack() {
    if (!active) return;
    active = false;
    try {
      await handlers.release();
    } catch (error) {
      console.error("Could not save before handing over", error);
    }
  }

  // Becomes the active tab: older tabs are asked to save and step back first, so this tab reads
  // their latest work. handlers.release (async) saves and stops; handlers.yielded shows the notice.
  function claim(nextHandlers) {
    handlers = nextHandlers;
    safeSet(ACTIVE_KEY, id);
    if (typeof BroadcastChannel !== "function") return Promise.resolve();
    channel = new BroadcastChannel(CHANNEL);
    let finish = null;
    let busy = 0;
    channel.onmessage = async (event) => {
      const message = event.data || {};
      if (message.type === "claim" && message.from !== id) {
        if (!active) return;
        channel.postMessage({ type: "busy", to: message.from });
        await stepBack();
        channel.postMessage({ type: "released", to: message.from });
        handlers.yielded();
      } else if (message.to === id && message.type === "busy") {
        busy += 1;
      } else if (message.to === id && message.type === "released") {
        busy -= 1;
        if (busy <= 0 && finish) finish();
      }
    };
    // A tab that was asleep (for example a phone tab in the background) may have missed the
    // message: it checks again when it comes back.
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState !== "visible" || !active || activeId() === id) return;
      await stepBack();
      handlers.yielded();
    });
    return new Promise((resolve) => {
      finish = resolve;
      channel.postMessage({ type: "claim", from: id });
      setTimeout(() => {
        if (!busy) resolve();
      }, ACK_WAIT_MS);
      setTimeout(resolve, RELEASE_WAIT_MS);
    });
  }

  function isActive() {
    return active;
  }

  return { claim, isActive };
})();
