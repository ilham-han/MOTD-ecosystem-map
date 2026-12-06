/*
 * MOTD Ecosystem Map — internationalisation (i18n)
 *
 * - Every UI string lives in `translations`, keyed by language code.
 * - English (`en`) is the reference: any key missing in another language falls back to English.
 * - Static HTML is translated through data attributes:
 *     data-i18n="key"              -> textContent
 *     data-i18n-placeholder="key"  -> placeholder attribute
 *     data-i18n-aria-label="key"   -> aria-label attribute
 * - Stored data (roles, relationship types) stays in English keys, so saved maps and
 *   exported JSON files work in every language. Only the display is translated.
 */
const I18N = (() => {
  const STORAGE_KEY = "motd-language";

  // Only languages whose translations a speaker has reviewed are enabled.
  // Unreviewed drafts for zh-CN, es, fr, de, pt-BR, ru, ar, hi, ja and ko are kept in git history
  // (commit 8fa68f4, file i18n.js). To restore one, copy its block back into `translations`
  // and add it here, for example { code: "ar", name: "العربية", dir: "rtl" }.
  const LANGUAGES = [
    { code: "en", name: "English", dir: "ltr" },
    { code: "id", name: "Bahasa Indonesia", dir: "ltr" },
  ];

  const translations = {
    en: {
      tagline: "Build food webs for speculative worlds.",
      addOrganism: "Add Organism",
      name: "Name",
      role: "Role",
      niche: "Niche",
      namePlaceholder: "Crystal ant queen",
      nichePlaceholder: "What it eats, where it lives, why it matters",
      creatureImage: "Creature image",
      addToMap: "Add to map",
      addRelationship: "Add Relationship",
      from: "From",
      relationship: "Relationship",
      to: "To",
      connect: "Connect",
      projects: "Projects",
      projectName: "Project name",
      newProject: "New project",
      newFromTemplate: "Template",
      templateTitle: "Start from a template",
      templateIntro: "A template copies ready-made maps into a new project or into the open project. The template itself never changes.",
      templateTarget: "Put it in",
      templateAsProject: "A new project",
      templateAsMap: "The open project \"{project}\"",
      projectNameFromTemplate: "Name of the new project",
      createFromTemplate: "Create",
      cancel: "Cancel",
      trash: "Trash",
      trashCount: "Trash ({count})",
      trashIntro: "Deleted projects, maps and organisms stay here for 30 days. After that they are removed for good.",
      trashEmpty: "The trash is empty.",
      restore: "Restore",
      deleteForever: "Delete forever",
      emptyTrash: "Empty trash",
      confirmDeleteForever: "Delete \"{name}\" forever? This cannot be undone.",
      confirmEmptyTrash: "Delete everything in the trash forever? This cannot be undone.",
      trashedProject: "Project · {maps} · deleted {date}",
      trashedMap: "Map in \"{project}\" · deleted {date}",
      trashedOrganism: "{role} in \"{map}\" ({project}) · deleted {date}",
      zoomFit: "Fit all",
      relationships: "Relationships",
      duplicateProject: "Duplicate",
      deleteProject: "Delete project",
      exportProject: "Export project",
      importProject: "Import project",
      untitledProject: "Untitled project",
      firstWorldName: "My first world",
      copyName: "{name} (copy)",
      mapPanel: "Ecosystem map",
      mapName: "Map name",
      mapTabs: "Maps in this project",
      newMap: "New map",
      newMapName: "Ecosystem {count}",
      mainMapName: "Main map",
      duplicateMap: "Duplicate map",
      deleteMap: "Delete map",
      importMap: "Import map",
      clearMap: "Clear map",
      saveError: "Your changes could not be saved in this browser. Storage may be full. Export your projects to keep a backup.",
      imageError: "This image could not be read. Try a JPG, PNG or WebP file.",
      organismCount: { one: "{count} organism", other: "{count} organisms" },
      mapCount: { one: "{count} map", other: "{count} maps" },
      syncOff: "Sync off",
      syncSignedOut: "Sign in to sync",
      syncSyncing: "Syncing…",
      syncSynced: "Synced {time}",
      syncPending: "Waiting to sync",
      syncOffline: "Offline, saved here",
      syncError: "Sync error",
      syncTitle: "Cloud sync",
      syncNotConfigured: "Cloud sync is not set up for this site yet, so projects are saved only in this browser. The site owner can switch it on by following SYNC_SETUP.md.",
      syncIntro: "Sign in to keep your projects in sync across your devices. Everything stays saved on this device when you are offline.",
      syncOwnerOnly: "Use the account you created in Supabase. Nobody can sign up here.",
      email: "Email",
      password: "Password",
      signIn: "Sign in",
      signedInAs: "Signed in as {email}",
      lastSynced: "Last synced: {time}",
      notSyncedYet: "Not synced yet",
      syncNow: "Sync now",
      signOut: "Sign out",
      signOutNote: "Signing out keeps a copy of your projects on this device.",
      close: "Close",
      authError: "Could not sign in: {message}",
      syncErrorDetail: "Last sync failed: {message}",
      mapIntro: "Start with organisms, then connect predator, prey, parasite, and symbiote relationships.",
      mapSummary: "Organisms: {organisms} · Relationships: {links}. Pan the board and zoom for complex worlds.",
      hideLeft: "Hide menu",
      showLeft: "Menu",
      hideRight: "Hide details",
      showRight: "Details",
      arrange: "Arrange",
      labelsOn: "Labels on",
      labelsOff: "Labels off",
      language: "Language",
      viewControls: "Map view controls",
      canvasLabel: "Ecosystem map canvas",
      zoomControls: "Zoom controls",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomReset: "Reset",
      selectedOrganism: "Selected Organism",
      emptyDetail: "Select a creature or plant on the map to inspect its role.",
      nicheNotes: "Niche notes",
      removeImage: "Remove image",
      save: "Save",
      delete: "Delete",
      worldChecks: "Worldbuilding Checks",
      checkEnergyOk: "Energy source exists.",
      checkEnergyMissing: "Add at least one producer or energy source.",
      checkLinksOk: "Organisms have visible dependencies.",
      checkLinksMissing: "Connect more organisms so the ecosystem has visible dependencies.",
      checkDecompOk: "Decomposition loop exists.",
      checkDecompMissing: "Add decomposers so dead matter returns to the system.",
      checkPredOk: "Predation pressure exists.",
      checkPredMissing: "Add predator pressure to drive adaptation.",
      noNotes: "No niche notes yet.",
      unnamed: "Unnamed organism",
      importError: "This file is not a valid ecosystem map JSON.",
      legendApex: "Apex",
      roles: {
        producer: "Producer",
        herbivore: "Herbivore",
        predator: "Predator",
        parasite: "Parasite",
        decomposer: "Decomposer",
        apex: "Apex threat",
      },
      relations: {
        eats: "eats",
        pollinates: "pollinates",
        hosts: "hosts",
        infects: "infects",
        competesWith: "competes with",
        protects: "protects",
      },
    },

    id: {
      tagline: "Bangun jaring makanan untuk dunia spekulatif.",
      addOrganism: "Tambah Organisme",
      name: "Nama",
      role: "Peran",
      niche: "Relung",
      namePlaceholder: "Ratu semut kristal",
      nichePlaceholder: "Apa yang dimakannya, di mana hidupnya, mengapa penting",
      creatureImage: "Gambar makhluk",
      addToMap: "Tambahkan ke peta",
      addRelationship: "Tambah Hubungan",
      from: "Dari",
      relationship: "Hubungan",
      to: "Ke",
      connect: "Hubungkan",
      projects: "Proyek",
      projectName: "Nama proyek",
      newProject: "Proyek baru",
      newFromTemplate: "Template",
      templateTitle: "Mulai dari template",
      templateIntro: "Template menyalin peta siap pakai ke proyek baru atau ke proyek yang sedang dibuka. Template-nya sendiri tidak pernah berubah.",
      templateTarget: "Masukkan ke",
      templateAsProject: "Proyek baru",
      templateAsMap: "Proyek yang terbuka: \"{project}\"",
      projectNameFromTemplate: "Nama proyek baru",
      createFromTemplate: "Buat",
      cancel: "Batal",
      trash: "Sampah",
      trashCount: "Sampah ({count})",
      trashIntro: "Proyek, peta, dan organisme yang dihapus disimpan di sini selama 30 hari. Setelah itu dihapus permanen.",
      trashEmpty: "Sampah kosong.",
      restore: "Pulihkan",
      deleteForever: "Hapus permanen",
      emptyTrash: "Kosongkan sampah",
      confirmDeleteForever: "Hapus \"{name}\" secara permanen? Tindakan ini tidak bisa dibatalkan.",
      confirmEmptyTrash: "Hapus permanen semua isi sampah? Tindakan ini tidak bisa dibatalkan.",
      trashedProject: "Proyek · {maps} · dihapus {date}",
      trashedMap: "Peta di \"{project}\" · dihapus {date}",
      trashedOrganism: "{role} di \"{map}\" ({project}) · dihapus {date}",
      zoomFit: "Lihat semua",
      relationships: "Hubungan",
      duplicateProject: "Duplikat",
      deleteProject: "Hapus proyek",
      exportProject: "Ekspor proyek",
      importProject: "Impor proyek",
      untitledProject: "Proyek tanpa judul",
      firstWorldName: "Dunia pertamaku",
      copyName: "{name} (salinan)",
      mapPanel: "Peta ekosistem",
      mapName: "Nama peta",
      mapTabs: "Peta dalam proyek ini",
      newMap: "Peta baru",
      newMapName: "Ekosistem {count}",
      mainMapName: "Peta utama",
      duplicateMap: "Duplikat peta",
      deleteMap: "Hapus peta",
      importMap: "Impor peta",
      clearMap: "Kosongkan peta",
      saveError: "Perubahan tidak bisa disimpan di browser ini. Penyimpanan mungkin penuh. Ekspor proyek agar punya cadangan.",
      imageError: "Gambar ini tidak bisa dibaca. Coba file JPG, PNG, atau WebP.",
      organismCount: { one: "{count} organisme", other: "{count} organisme" },
      mapCount: { one: "{count} peta", other: "{count} peta" },
      syncOff: "Sinkron mati",
      syncSignedOut: "Masuk untuk sinkron",
      syncSyncing: "Menyinkronkan…",
      syncSynced: "Tersinkron {time}",
      syncPending: "Menunggu sinkron",
      syncOffline: "Offline, tersimpan di sini",
      syncError: "Gagal sinkron",
      syncTitle: "Sinkron cloud",
      syncNotConfigured: "Sinkron cloud belum diatur untuk situs ini, jadi proyek hanya tersimpan di browser ini. Pemilik situs bisa mengaktifkannya dengan mengikuti SYNC_SETUP.md.",
      syncIntro: "Masuk agar proyek tersinkron di semua perangkat Anda. Semua tetap tersimpan di perangkat ini saat offline.",
      syncOwnerOnly: "Pakai akun yang Anda buat di Supabase. Tidak ada pendaftaran di sini.",
      email: "Email",
      password: "Kata sandi",
      signIn: "Masuk",
      signedInAs: "Masuk sebagai {email}",
      lastSynced: "Terakhir sinkron: {time}",
      notSyncedYet: "Belum pernah sinkron",
      syncNow: "Sinkron sekarang",
      signOut: "Keluar",
      signOutNote: "Setelah keluar, salinan proyek tetap tersimpan di perangkat ini.",
      close: "Tutup",
      authError: "Gagal masuk: {message}",
      syncErrorDetail: "Sinkron terakhir gagal: {message}",
      mapIntro: "Mulai dengan organisme, lalu hubungkan relasi predator, mangsa, parasit, dan simbion.",
      mapSummary: "Organisme: {organisms} · Hubungan: {links}. Geser papan dan perbesar untuk dunia yang kompleks.",
      hideLeft: "Sembunyikan menu",
      showLeft: "Menu",
      hideRight: "Sembunyikan detail",
      showRight: "Detail",
      arrange: "Atur",
      labelsOn: "Label aktif",
      labelsOff: "Label nonaktif",
      language: "Bahasa",
      viewControls: "Kontrol tampilan peta",
      canvasLabel: "Kanvas peta ekosistem",
      zoomControls: "Kontrol zoom",
      zoomIn: "Perbesar",
      zoomOut: "Perkecil",
      zoomReset: "Atur ulang",
      selectedOrganism: "Organisme Terpilih",
      emptyDetail: "Pilih makhluk atau tumbuhan di peta untuk melihat perannya.",
      nicheNotes: "Catatan relung",
      removeImage: "Hapus gambar",
      save: "Simpan",
      delete: "Hapus",
      worldChecks: "Pemeriksaan Worldbuilding",
      checkEnergyOk: "Sumber energi tersedia.",
      checkEnergyMissing: "Tambahkan minimal satu produsen atau sumber energi.",
      checkLinksOk: "Ketergantungan antarorganisme sudah terlihat.",
      checkLinksMissing: "Hubungkan lebih banyak organisme agar ketergantungan dalam ekosistem terlihat.",
      checkDecompOk: "Siklus penguraian tersedia.",
      checkDecompMissing: "Tambahkan pengurai agar materi mati kembali ke sistem.",
      checkPredOk: "Tekanan predasi tersedia.",
      checkPredMissing: "Tambahkan tekanan predator untuk mendorong adaptasi.",
      noNotes: "Belum ada catatan relung.",
      unnamed: "Organisme tanpa nama",
      importError: "File ini bukan JSON peta ekosistem yang valid.",
      legendApex: "Puncak",
      roles: {
        producer: "Produsen",
        herbivore: "Herbivora",
        predator: "Predator",
        parasite: "Parasit",
        decomposer: "Pengurai",
        apex: "Ancaman puncak",
      },
      relations: {
        eats: "memakan",
        pollinates: "menyerbuki",
        hosts: "menjadi inang bagi",
        infects: "menginfeksi",
        competesWith: "bersaing dengan",
        protects: "melindungi",
      },
    },

  };

  // Stored relationship values (English) -> translation keys.
  const RELATION_KEYS = {
    eats: "eats",
    pollinates: "pollinates",
    hosts: "hosts",
    infects: "infects",
    "competes with": "competesWith",
    protects: "protects",
  };

  const listeners = [];
  let current = detectLanguage();

  function isSupported(code) {
    return LANGUAGES.some((language) => language.code === code);
  }

  // Map any browser/URL language tag ("zh-TW", "pt-PT", "in", "en-GB") to a supported code.
  function matchLanguage(tag) {
    if (!tag) return null;
    const lower = String(tag).toLowerCase();
    const exact = LANGUAGES.find((language) => language.code.toLowerCase() === lower);
    if (exact) return exact.code;
    const base = lower.split("-")[0];
    if (base === "in") return "id"; // legacy ISO code for Indonesian
    const partial = LANGUAGES.find((language) => language.code.toLowerCase().split("-")[0] === base);
    return partial ? partial.code : null;
  }

  function detectLanguage() {
    const fromUrl = matchLanguage(new URLSearchParams(window.location.search).get("lang"));
    if (fromUrl) return fromUrl;
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      stored = null;
    }
    if (stored && isSupported(stored)) return stored;
    const browserLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const tag of browserLanguages) {
      const match = matchLanguage(tag);
      if (match) return match;
    }
    return "en";
  }

  function lookup(dictionary, key) {
    return key.split(".").reduce((value, part) => (value && value[part] !== undefined ? value[part] : undefined), dictionary);
  }

  function t(key, vars = {}) {
    let value = lookup(translations[current], key);
    if (typeof value !== "string") value = lookup(translations.en, key);
    if (typeof value !== "string") return key;
    return value.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? vars[name] : match));
  }

  function relationLabel(type) {
    const key = RELATION_KEYS[type];
    return key ? t(`relations.${key}`) : type;
  }

  function formatNumber(value, options) {
    try {
      return new Intl.NumberFormat(current, options).format(value);
    } catch (error) {
      return String(value);
    }
  }

  // Picks the plural form for the active language, e.g. "1 organism" / "6 organisms".
  function plural(key, count) {
    let category = "other";
    try {
      category = new Intl.PluralRules(current).select(count);
    } catch (error) {
      category = count === 1 ? "one" : "other";
    }
    const formatted = formatNumber(count);
    const specific = `${key}.${category}`;
    const value = t(specific, { count: formatted });
    return value === specific ? t(`${key}.other`, { count: formatted }) : value;
  }

  function formatDate(timestamp) {
    try {
      return new Intl.DateTimeFormat(current, { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
    } catch (error) {
      return new Date(timestamp).toLocaleString();
    }
  }

  function formatTime(timestamp) {
    try {
      return new Intl.DateTimeFormat(current, { timeStyle: "short" }).format(new Date(timestamp));
    } catch (error) {
      return new Date(timestamp).toLocaleTimeString();
    }
  }

  function getLanguage() {
    return current;
  }

  function getDirection() {
    return LANGUAGES.find((language) => language.code === current)?.dir || "ltr";
  }

  function applyDocument(root = document) {
    document.documentElement.lang = current;
    document.documentElement.dir = getDirection();
    root.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = t(element.dataset.i18n);
    });
    root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
    });
    root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
    });
  }

  function setLanguage(code) {
    const next = matchLanguage(code) || "en";
    current = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (error) {
      // Private mode or blocked storage: the choice simply is not remembered.
    }
    applyDocument();
    listeners.forEach((listener) => listener(next));
  }

  function onChange(listener) {
    listeners.push(listener);
  }

  return {
    LANGUAGES,
    translations,
    t,
    relationLabel,
    formatNumber,
    plural,
    formatDate,
    formatTime,
    getLanguage,
    getDirection,
    applyDocument,
    setLanguage,
    onChange,
  };
})();
