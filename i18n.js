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
      newProject: "New world",
      newFromTemplate: "New from Ant World",
      duplicateProject: "Duplicate",
      deleteProject: "Delete project",
      clearMap: "Clear map",
      exportJson: "Export JSON",
      importJson: "Import JSON",
      untitledWorld: "Untitled world",
      firstWorldName: "My first world",
      seedProjectName: "The World of Ant",
      copyName: "{name} (copy)",
      confirmDelete: "Delete \"{name}\"? Its map is removed from this browser and cannot be undone. Export it as JSON first if you want a backup.",
      saveError: "Your changes could not be saved in this browser. Storage may be full. Export your projects as JSON to keep a backup.",
      organismCount: { one: "{count} organism", other: "{count} organisms" },
      mapIntro: "Start with organisms, then connect predator, prey, parasite, and symbiote relationships.",
      mapSummary: "Organisms: {organisms} · Relationships: {links}. Pan the board and zoom for complex worlds.",
      hideLeft: "Hide left",
      showLeft: "Show left",
      hideRight: "Hide right",
      showRight: "Show right",
      canvasOnly: "Canvas only",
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
      seed: {
        fungalTower: { name: "Fungal Tower", notes: "Chemosynthetic fungal pillars that feed on mineral vents and lightless moisture." },
        amberAphid: { name: "Amber Aphid Herd", notes: "Soft-bodied grazers farmed by ant descendants for sweet resin secretions." },
        glassAnt: { name: "Glass-Mandible Ant", notes: "Fast tunnel hunter with transparent cutting jaws and vibration tracking." },
        sporeWasp: { name: "Spore Wasp", notes: "Injects larvae into aphid herds, then spreads mind-altering spores." },
        boneMold: { name: "Bone Mold", notes: "Breaks down dead shells and returns calcium to the fungal towers." },
        hollowQueen: { name: "The Hollow Queen", notes: "A colony-sized horror organism that imitates ant pheromones to control wars." },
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
      newProject: "Dunia baru",
      newFromTemplate: "Baru dari Dunia Semut",
      duplicateProject: "Duplikat",
      deleteProject: "Hapus proyek",
      clearMap: "Kosongkan peta",
      exportJson: "Ekspor JSON",
      importJson: "Impor JSON",
      untitledWorld: "Dunia tanpa judul",
      firstWorldName: "Dunia pertamaku",
      seedProjectName: "The World of Ant",
      copyName: "{name} (salinan)",
      confirmDelete: "Hapus \"{name}\"? Petanya akan dihapus dari browser ini dan tidak bisa dibatalkan. Ekspor dulu sebagai JSON jika ingin menyimpan cadangan.",
      saveError: "Perubahan tidak bisa disimpan di browser ini. Penyimpanan mungkin penuh. Ekspor proyek sebagai JSON agar punya cadangan.",
      organismCount: { one: "{count} organisme", other: "{count} organisme" },
      mapIntro: "Mulai dengan organisme, lalu hubungkan relasi predator, mangsa, parasit, dan simbion.",
      mapSummary: "Organisme: {organisms} · Hubungan: {links}. Geser papan dan perbesar untuk dunia yang kompleks.",
      hideLeft: "Sembunyikan kiri",
      showLeft: "Tampilkan kiri",
      hideRight: "Sembunyikan kanan",
      showRight: "Tampilkan kanan",
      canvasOnly: "Kanvas saja",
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
      seed: {
        fungalTower: { name: "Menara Jamur", notes: "Pilar jamur kemosintetik yang hidup dari celah mineral dan kelembapan tanpa cahaya." },
        amberAphid: { name: "Kawanan Kutu Daun Amber", notes: "Perumput bertubuh lunak yang diternakkan keturunan semut demi sekresi resin manis." },
        glassAnt: { name: "Semut Rahang Kaca", notes: "Pemburu terowongan yang cepat dengan rahang pemotong transparan dan pelacak getaran." },
        sporeWasp: { name: "Tawon Spora", notes: "Menyuntikkan larva ke kawanan kutu daun, lalu menyebarkan spora pengubah pikiran." },
        boneMold: { name: "Jamur Tulang", notes: "Menguraikan cangkang mati dan mengembalikan kalsium ke menara jamur." },
        hollowQueen: { name: "Ratu Hampa", notes: "Organisme horor seukuran koloni yang meniru feromon semut untuk mengendalikan perang." },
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
    getLanguage,
    getDirection,
    applyDocument,
    setLanguage,
    onChange,
  };
})();
