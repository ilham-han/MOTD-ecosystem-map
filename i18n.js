/*
 * MOTD Ecosystem Map — internationalisation (i18n)
 *
 * - Every UI string lives in `translations`, keyed by language code.
 * - English (`en`) is the reference: any key missing in another language falls back to English.
 * - Static HTML is translated through data attributes:
 *     data-i18n="key"              -> textContent
 *     data-i18n-placeholder="key"  -> placeholder attribute
 *     data-i18n-aria-label="key"   -> aria-label attribute
 *     data-i18n-title="key"        -> title attribute (tooltip)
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
      templateTitle: "Add maps from a template",
      views: "View",
      viewLabels: "Labels",
      viewLegend: "Legend",
      viewChecks: "Worldbuilding checks",
      renameProject: "Rename",
      renameProjectTitle: "Rename project",
      renameMap: "Rename map",
      tidyMap: "Tidy map",
      tidyHint: "Tidy map lines organisms up by role: producers to apex threats, then parasites and decomposers, with fewer crossing lines. Undo with the ↶ button or Ctrl+Z.",
      undo: "Undo (Ctrl+Z)",
      worldPanel: "World",
      worldIntro: "What \"{project}\" is like everywhere: it applies to all its ecosystem maps. Grey text shows Earth for comparison.",
      worldDescription: "Description",
      worldDescriptionPlaceholder: "Planet, era, landscape, what makes life here unusual…",
      ecosystemIntro: "About \"{map}\": the place where this food web lives. Grey text shows the World value or an example.",
      ecosystemDescription: "About this ecosystem",
      ecosystemDescriptionPlaceholder: "For example: a cave under the northern ice, no light, warm mineral water…",
      ecosystemTag: "Ecosystem",
      addProperty: "+ Add property…",
      otherProperty: "Other (your own name)…",
      newPropertyTitle: "New property",
      propertyName: "Property name",
      add: "Add",
      removeProperty: "Remove {name}",
      worldValue: "World: {value}",
      earthValue: "Earth: {value}",
      prop_oxygen: "Oxygen (O₂)",
      prop_carbonDioxide: "Carbon dioxide (CO₂)",
      prop_pressure: "Air pressure",
      prop_gravity: "Gravity",
      prop_temperature: "Temperature",
      prop_dayLength: "Day length",
      prop_yearLength: "Year length",
      prop_axialTilt: "Axial tilt (seasons)",
      prop_light: "Light source",
      prop_waterCover: "Water cover",
      prop_salinity: "Salinity",
      prop_dissolvedOxygen: "Dissolved oxygen (water)",
      prop_humidity: "Humidity",
      prop_terrain: "Terrain",
      prop_climate: "Climate and seasons",
      prop_soil: "Soil and minerals",
      prop_habitatType: "Habitat type",
      prop_location: "Location",
      prop_energySource: "Energy source (base of the food web)",
      prop_water: "Water",
      prop_depthAltitude: "Depth / altitude",
      prop_size: "Size / area",
      ex_habitatType: "e.g. deep-sea vent, rainforest, cave, tundra",
      ex_location: "e.g. northern continent, 2 km underground",
      ex_energySource: "e.g. sunlight, chemosynthesis, marine snow, bat guano",
      ex_water: "e.g. fresh lake, brine pools, none",
      ex_depthAltitude: "e.g. 3,000 m below sea level",
      ex_size: "e.g. 50 km², one cave system",
      earth_oxygen: "20.95% of dry air",
      earth_carbonDioxide: "about 427 ppm (2025)",
      earth_pressure: "1 atm (1014 mb) at sea level",
      earth_gravity: "1 g (9.8 m/s²)",
      earth_temperature: "15 °C on average",
      earth_dayLength: "24 hours",
      earth_yearLength: "365.24 days",
      earth_axialTilt: "23.44°",
      earth_light: "the Sun, a G-type star",
      earth_waterCover: "71% of the surface",
      earth_salinity: "about 35 g/kg in the oceans",
      earth_dissolvedOxygen: "depends on temperature: cold water holds more",
      worldHints: "Hints about these conditions",
      ignoreHint: "Ignore",
      showIgnored: "Show ignored hints ({count})",
      hintPressureLow: "Air pressure {value}: below about 0.062 atm (6.3 kPa, the Armstrong limit) water boils at 37 °C, so the body fluids of a warm-blooded animal like us would boil. Life here needs a pressure-tight or cold body.",
      hintGravityHigh: "Gravity {value}: above about 1.5 g, a climate-model study suggests plants grow shorter. By the square-cube law, large land animals also need much thicker legs and bones.",
      hintGravityLow: "Gravity {value}: Mars (0.38 g) lost most of its air to space, helped by having no global magnetic field. A small world needs a reason to keep its atmosphere (a magnetic field, steady volcanic gas).",
      hintDayLong: "Day length {value}: long days and nights mean big swings between heat and cold. The Moon has about two weeks of daylight and goes from about 127 °C to −173 °C. A thick atmosphere or ocean evens this out.",
      hintTiltLow: "Axial tilt {value}: below about 5° there are almost no seasons; climate depends on latitude alone.",
      hintTiltHigh: "Axial tilt {value}: above about 54° the poles get more sunlight over a year than the equator, so seasons are extreme and ice may form at the equator instead of the poles.",
      hintWorldEmpty: "Describe this world in the World section (oxygen, light, temperature…) to get hints about its conditions.",
      hintOxygenLow: "Oxygen {value}: below about 16%, plant material hardly catches fire, so wildfires would be rare or absent.",
      hintOxygenHigh: "Oxygen {value}: above about 25%, wildfires start more easily and burn more often. How high oxygen can go before forests suffer is still debated (25–35%).",
      hintCarbonDioxide: "CO₂ {value}: from 4% (40,000 ppm) air is immediately dangerous to humans. Air-breathing animals here need a way to cope with it.",
      hintHot: "Temperature {value}: above about 50 °C almost no animal on Earth survives for long; only microbes grow at up to 122 °C.",
      hintFrozen: "Temperature {value}: always below 0 °C, so fresh water is frozen. Where does liquid water come from (salt, pressure, heat from below)?",
      hintHypoxic: "Dissolved oxygen {value}: below 2 mg/L water counts as hypoxic, a \"dead zone\" where most aquatic animals cannot live.",
      hintLight: "Light source {value}: {reason} Yet the notes of {names} name no other energy source. Say what it lives on: chemosynthesis, or food from outside such as marine snow, carrion, guano or leaf litter.",
      atlasWorld: "World map",
      atlasSummary: "Paint or generate the world, cut out regions for more detail, and pin ecosystem maps where they live.",
      atlasSheet: "Map shown",
      atlasTools: "Tools",
      tool_move: "Move",
      tool_paint: "Paint",
      tool_fill: "Fill",
      tool_label: "Label",
      tool_region: "Region",
      tool_pin: "Ecosystem pin",
      help_move: "Drag to move around, scroll to zoom. Click a region or a pin to open it.",
      help_paint: "Drag to paint the chosen biome. Alt+click picks the biome under the pointer.",
      help_fill: "Click to fill a connected area with the chosen biome.",
      help_label: "Click to add a name to the map. Drag a name to move it, double-click to edit it, right-click to remove it.",
      help_region: "Drag a rectangle over part of this map to make a more detailed region map of it. Pins inside move into the region. Regions can have smaller regions inside.",
      help_pin: "Click where an ecosystem lives to pin one of this project's ecosystem maps there. Its habitat type is filled in from the biome.",
      biome: "Biome",
      brushSize: "Brush",
      biomes: "Biomes",
      generateTemplate: "Kind of world",
      generate: "Generate",
      gen_pangea: "Pangea (one supercontinent)",
      gen_continents: "Continents",
      gen_archipelago: "Archipelago",
      gen_island: "Single island",
      gen_ocean: "Empty ocean",
      generateConfirm: "Replace the painted map with a new one? Labels and pins stay. You can undo this.",
      uploadMapImage: "Upload map image",
      replaceMapImage: "Replace image",
      paintOpacity: "Painted layer",
      renameRegion: "Rename",
      renameRegionTitle: "Rename region",
      deleteRegionConfirm: "Delete the region \"{name}\"? Its ecosystem maps are kept.",
      openRegion: "Open region {name}",
      openEcosystem: "Open ecosystem map {name}",
      newLabelTitle: "Name on the map",
      editLabelTitle: "Edit name on the map",
      labelText: "Text",
      removeLabelConfirm: "Remove this name from the map?",
      removePinConfirm: "Remove this pin? The ecosystem map is kept.",
      newRegionTitle: "New region",
      newRegionName: "Region {count}",
      regionName: "Region name",
      pinTitle: "Ecosystem on the map",
      pinMap: "Ecosystem map",
      pinNewMap: "New ecosystem map…",
      place: "Place",
      pinBiome: "Biome here: {biome}. It becomes the ecosystem's habitat type if that is still empty.",
      biome_ocean: "Ocean",
      biome_lake: "Lake",
      biome_ice: "Ice",
      biome_tundra: "Tundra",
      biome_taiga: "Boreal forest (taiga)",
      biome_temperateForest: "Temperate forest",
      biome_temperateRainforest: "Temperate rainforest",
      biome_tropicalRainforest: "Tropical rainforest",
      biome_wetland: "Wetland",
      biome_grassland: "Grassland",
      biome_savanna: "Savanna",
      biome_semiArid: "Semi-arid",
      biome_desert: "Desert",
      biome_mountain: "Mountains",
      biome_mangrove: "Mangrove",
      renameBiome: "Rename biome",
      renameBiomeTitle: "Name for {biome} in this project",
      biomeNameLabel: "Biome name (write the original name to restore it)",
      atlasUp: "Up to {name}",
      regionPins: "{count} ecosystem map(s) pinned inside",
      biomeHints: "Biome hints",
      biomeHintsHelp: "Hints when an ecosystem pinned here does not fit its biome by Earth's rules. Turn off for a place with other rules; regions inside follow, unless you turn them back on there.",
      biomeHintsInherited: "Off because {name} has biome hints off",
      biomeHintsOffHere: "Biome hints off",
      biomeHintsOnHere: "Biome hints on here",
      biomeHintsOverride: "On here, although {name} has biome hints off",
      deleteRegionWithInnerConfirm: "Delete the region \"{name}\" and the {count} smaller region(s) inside it? Their ecosystem maps are kept.",
      biomesFromImage: "Biomes from image",
      imageColorsIntro: "Choose the biome for each colour of the image. The painted biomes are replaced; you can undo this.",
      imageColor: "Colour ({share}% of the map)",
      imageTransparent: "Transparent ({share}% of the map)",
      applyBiomes: "Apply",
      hintBiomeHabitat: "Habitat type “{value}” does not match the biome where this map is pinned: {biome} ({place}). Move the pin, or change the habitat type.",
      hintBiomeTemperature: "Temperature {value} is unusual for {biome} ({place}), which is {range}.",
      biomeRange_ice: "below 0 °C in every month",
      biomeRange_tundra: "below about 3 °C on average",
      biomeRange_taiga: "below about 3 °C on average",
      biomeRange_temperate: "about 5–20 °C on average",
      biomeRange_tropicalRainforest: "about 20–30 °C on average",
      biomeRange_savanna: "18 °C or warmer in every month",
      biomeRange_mangrove: "mostly found where the winter sea is about 20 °C or warmer",
      hintBiomeClimate: "“{value}” is unusual for {biome} ({place}): {reason}",
      biomeReason_dry: "rainforests and wetlands are wet all year.",
      biomeReason_wet: "deserts get less than about 250 mm of rain a year.",
      biomeReason_cold: "tropical biomes stay warm all year.",
      biomeReason_hot: "polar ice and tundra stay cold all year.",
      biomeReason_frost: "mangroves cannot survive freezing.",
      lightReason_none: "without light there is no photosynthesis. Food webs in the dark run on chemosynthesis, as at hydrothermal vents, or on food from outside, as in caves.",
      lightReason_bio: "bioluminescence turns chemical energy an organism already has into light, so it adds no new energy to the food web.",
      lightReason_moon: "moonlight is reflected sunlight, hundreds of thousands of times dimmer than direct sunlight (about 0.1 lux against 100,000 lux), far too little for photosynthesis.",
      lightReason_heat: "the glow of hot rock or fire is mostly infrared and very faint. A bacterium from a deep-sea vent is the first organism known to photosynthesise with such light.",
      lightReason_glow: "a glow from crystals, minerals or the sky is far dimmer than sunlight, too little for photosynthesis.",
      hintPlanetWide: "{name} in this ecosystem differs from the World value. It is the same everywhere on one planet: change it in World, unless this map is on another world.",
      startWith: "Start with",
      startEmpty: "Empty",
      startEmptyDescription: "One empty map.",
      create: "Create",
      addTemplate: "Add maps",
      otherTabTitle: "Open in another tab",
      otherTabText: "MOTD Ecosystem Map is now open in another tab. This tab saved your work and stopped, so the two tabs cannot overwrite each other or sign each other out.",
      useHere: "Use in this tab",
      syncSignedOutUnexpected: "You were signed out automatically on {time}: {reason} Your projects are still on this device; sign in again to continue syncing.",
      reasonTokenReused: "the sign-in was renewed in two places at once (often two open tabs), so the server ended it for safety.",
      reasonSessionGone: "the server no longer knows this sign-in.",
      reasonSessionExpired: "the sign-in reached its time limit.",
      reasonOther: "the server refused to renew the sign-in ({code}).",
      reasonUnknown: "the sign-in could not be renewed.",
      templateIntro: "The template's maps are added as new tabs in \"{project}\". The template itself never changes.",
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
      language: "Language",
      canvasLabel: "Ecosystem map canvas",
      zoomControls: "Zoom controls",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomReset: "Reset",
      selectedOrganism: "Selected Organism",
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
      templateTitle: "Tambah peta dari template",
      views: "Tampilan",
      viewLabels: "Label",
      viewLegend: "Legenda",
      viewChecks: "Pemeriksaan worldbuilding",
      renameProject: "Ganti nama",
      renameProjectTitle: "Ganti nama proyek",
      renameMap: "Ganti nama peta",
      tidyMap: "Rapikan peta",
      tidyHint: "Rapikan peta menyusun organisme per peran: produsen sampai predator puncak, lalu parasit dan pengurai, dengan garis yang lebih sedikit bersilangan. Batalkan dengan tombol ↶ atau Ctrl+Z.",
      undo: "Urungkan (Ctrl+Z)",
      worldPanel: "Dunia",
      worldIntro: "Karakter \"{project}\" secara global: berlaku untuk semua peta ekosistemnya. Teks abu-abu menunjukkan Bumi sebagai pembanding.",
      worldDescription: "Deskripsi",
      worldDescriptionPlaceholder: "Planet, zaman, bentang alam, apa yang membuat kehidupan di sini tidak biasa…",
      ecosystemIntro: "Tentang \"{map}\": tempat jaring makanan ini hidup. Teks abu-abu menunjukkan nilai Dunia atau contoh.",
      ecosystemDescription: "Tentang ekosistem ini",
      ecosystemDescriptionPlaceholder: "Misalnya: gua di bawah es utara, tanpa cahaya, air mineral hangat…",
      ecosystemTag: "Ekosistem",
      addProperty: "+ Tambah properti…",
      otherProperty: "Lainnya (nama sendiri)…",
      newPropertyTitle: "Properti baru",
      propertyName: "Nama properti",
      add: "Tambah",
      removeProperty: "Hapus {name}",
      worldValue: "Dunia: {value}",
      earthValue: "Bumi: {value}",
      prop_oxygen: "Kadar oksigen (O₂)",
      prop_carbonDioxide: "Karbon dioksida (CO₂)",
      prop_pressure: "Tekanan udara",
      prop_gravity: "Gravitasi",
      prop_temperature: "Suhu",
      prop_dayLength: "Panjang hari",
      prop_yearLength: "Panjang tahun",
      prop_axialTilt: "Kemiringan sumbu (musim)",
      prop_light: "Sumber cahaya",
      prop_waterCover: "Luas perairan",
      prop_salinity: "Salinitas",
      prop_dissolvedOxygen: "Oksigen terlarut (air)",
      prop_humidity: "Kelembapan",
      prop_terrain: "Medan / geografi",
      prop_climate: "Iklim dan musim",
      prop_soil: "Tanah dan mineral",
      prop_habitatType: "Jenis habitat",
      prop_location: "Lokasi",
      prop_energySource: "Sumber energi (dasar jaring makanan)",
      prop_water: "Air",
      prop_depthAltitude: "Kedalaman / ketinggian",
      prop_size: "Luas / ukuran",
      ex_habitatType: "mis. ventilasi laut dalam, hutan hujan, gua, tundra",
      ex_location: "mis. benua utara, 2 km di bawah tanah",
      ex_energySource: "mis. cahaya matahari, kemosintesis, salju laut, guano kelelawar",
      ex_water: "mis. danau tawar, kolam air asin, tidak ada",
      ex_depthAltitude: "mis. 3.000 m di bawah permukaan laut",
      ex_size: "mis. 50 km², satu sistem gua",
      earth_oxygen: "20,95% udara kering",
      earth_carbonDioxide: "sekitar 427 ppm (2025)",
      earth_pressure: "1 atm (1014 mb) di permukaan laut",
      earth_gravity: "1 g (9,8 m/s²)",
      earth_temperature: "rata-rata 15 °C",
      earth_dayLength: "24 jam",
      earth_yearLength: "365,24 hari",
      earth_axialTilt: "23,44°",
      earth_light: "Matahari, bintang tipe G",
      earth_waterCover: "71% permukaan",
      earth_salinity: "sekitar 35 g/kg di laut",
      earth_dissolvedOxygen: "tergantung suhu: air dingin menyimpan lebih banyak",
      worldHints: "Petunjuk tentang kondisi ini",
      ignoreHint: "Abaikan",
      showIgnored: "Tampilkan petunjuk yang diabaikan ({count})",
      hintPressureLow: "Tekanan udara {value}: di bawah sekitar 0,062 atm (6,3 kPa, batas Armstrong) air mendidih pada 37 °C, jadi cairan tubuh hewan berdarah panas seperti kita akan mendidih. Kehidupan di sini butuh tubuh yang kedap tekanan atau bersuhu dingin.",
      hintGravityHigh: "Gravitasi {value}: di atas sekitar 1,5 g, sebuah studi model iklim menunjukkan tumbuhan tumbuh lebih pendek. Menurut hukum kuadrat-kubik, hewan darat besar juga butuh kaki dan tulang yang jauh lebih tebal.",
      hintGravityLow: "Gravitasi {value}: Mars (0,38 g) kehilangan sebagian besar udaranya ke luar angkasa, antara lain karena tidak punya medan magnet global. Dunia kecil butuh alasan untuk mempertahankan atmosfernya (medan magnet, gas vulkanik yang terus keluar).",
      hintDayLong: "Panjang hari {value}: siang dan malam yang panjang membuat perbedaan panas dan dingin sangat besar. Bulan mendapat sekitar dua minggu cahaya dan suhunya berkisar dari sekitar 127 °C sampai −173 °C. Atmosfer tebal atau lautan bisa meredamnya.",
      hintTiltLow: "Kemiringan sumbu {value}: di bawah sekitar 5° hampir tidak ada musim; iklim hanya bergantung pada lintang.",
      hintTiltHigh: "Kemiringan sumbu {value}: di atas sekitar 54° kutub mendapat lebih banyak cahaya dalam setahun daripada khatulistiwa, jadi musimnya ekstrem dan es bisa terbentuk di khatulistiwa, bukan di kutub.",
      hintWorldEmpty: "Isi bagian Dunia (oksigen, cahaya, suhu…) untuk mendapat petunjuk tentang kondisinya.",
      hintOxygenLow: "Oksigen {value}: di bawah sekitar 16%, bahan tumbuhan sulit terbakar, jadi kebakaran hutan jarang atau tidak ada.",
      hintOxygenHigh: "Oksigen {value}: di atas sekitar 25%, kebakaran hutan lebih mudah terjadi dan lebih sering. Seberapa tinggi oksigen bisa naik sebelum hutan terganggu masih diperdebatkan (25–35%).",
      hintCarbonDioxide: "CO₂ {value}: mulai 4% (40.000 ppm) udara langsung berbahaya bagi manusia. Hewan yang bernapas udara di sini perlu cara untuk menghadapinya.",
      hintHot: "Suhu {value}: di atas sekitar 50 °C hampir tidak ada hewan di Bumi yang bertahan lama; hanya mikroba yang tumbuh hingga 122 °C.",
      hintFrozen: "Suhu {value}: selalu di bawah 0 °C, jadi air tawar membeku. Dari mana air cair berasal (garam, tekanan, panas dari bawah)?",
      hintHypoxic: "Oksigen terlarut {value}: di bawah 2 mg/L air tergolong hipoksia, \"zona mati\" tempat sebagian besar hewan air tidak bisa hidup.",
      hintLight: "Sumber cahaya {value}: {reason} Namun catatan {names} tidak menyebut sumber energi lain. Tulis dari mana ia hidup: kemosintesis, atau makanan dari luar seperti salju laut, bangkai, guano, atau serasah.",
      atlasWorld: "Peta dunia",
      atlasSummary: "Lukis atau buat dunia secara otomatis, potong region untuk detail lebih, dan sematkan peta ekosistem di tempat hidupnya.",
      atlasSheet: "Peta yang ditampilkan",
      atlasTools: "Alat",
      tool_move: "Geser",
      tool_paint: "Lukis",
      tool_fill: "Isi",
      tool_label: "Nama",
      tool_region: "Region",
      tool_pin: "Pin ekosistem",
      help_move: "Seret untuk bergeser, gulir untuk zoom. Klik region atau pin untuk membukanya.",
      help_paint: "Seret untuk melukis bioma yang dipilih. Alt+klik mengambil bioma di bawah kursor.",
      help_fill: "Klik untuk mengisi satu area yang tersambung dengan bioma yang dipilih.",
      help_label: "Klik untuk menambahkan nama di peta. Seret nama untuk memindahkannya, klik dua kali untuk mengubahnya, klik kanan untuk menghapusnya.",
      help_region: "Seret persegi di atas bagian peta ini untuk membuat peta region yang lebih detail. Pin di dalamnya ikut pindah ke region. Region bisa punya region lebih kecil di dalamnya.",
      help_pin: "Klik tempat sebuah ekosistem hidup untuk menyematkan salah satu peta ekosistem proyek ini. Jenis habitatnya diisi dari bioma.",
      biome: "Bioma",
      brushSize: "Kuas",
      biomes: "Bioma",
      generateTemplate: "Jenis dunia",
      generate: "Buat otomatis",
      gen_pangea: "Pangea (satu superbenua)",
      gen_continents: "Beberapa benua",
      gen_archipelago: "Kepulauan",
      gen_island: "Satu pulau",
      gen_ocean: "Lautan kosong",
      generateConfirm: "Ganti peta yang sudah dilukis dengan yang baru? Nama dan pin tetap ada. Anda bisa mengurungkannya.",
      uploadMapImage: "Unggah gambar peta",
      replaceMapImage: "Ganti gambar",
      paintOpacity: "Lapisan lukisan",
      renameRegion: "Ganti nama",
      renameRegionTitle: "Ganti nama region",
      deleteRegionConfirm: "Hapus region \"{name}\"? Peta ekosistemnya tetap disimpan.",
      openRegion: "Buka region {name}",
      openEcosystem: "Buka peta ekosistem {name}",
      newLabelTitle: "Nama di peta",
      editLabelTitle: "Ubah nama di peta",
      labelText: "Teks",
      removeLabelConfirm: "Hapus nama ini dari peta?",
      removePinConfirm: "Hapus pin ini? Peta ekosistemnya tetap disimpan.",
      newRegionTitle: "Region baru",
      newRegionName: "Region {count}",
      regionName: "Nama region",
      pinTitle: "Ekosistem di peta",
      pinMap: "Peta ekosistem",
      pinNewMap: "Peta ekosistem baru…",
      place: "Sematkan",
      pinBiome: "Bioma di sini: {biome}. Ini menjadi jenis habitat ekosistem bila masih kosong.",
      biome_ocean: "Laut",
      biome_lake: "Danau",
      biome_ice: "Es",
      biome_tundra: "Tundra",
      biome_taiga: "Hutan boreal (taiga)",
      biome_temperateForest: "Hutan beriklim sedang",
      biome_temperateRainforest: "Hutan hujan beriklim sedang",
      biome_tropicalRainforest: "Hutan hujan tropis",
      biome_wetland: "Lahan basah",
      biome_grassland: "Padang rumput",
      biome_savanna: "Sabana",
      biome_semiArid: "Semi-kering",
      biome_desert: "Gurun",
      biome_mountain: "Pegunungan",
      biome_mangrove: "Hutan mangrove",
      renameBiome: "Ganti nama bioma",
      renameBiomeTitle: "Nama untuk {biome} di proyek ini",
      biomeNameLabel: "Nama bioma (tulis nama aslinya untuk mengembalikan)",
      atlasUp: "Naik ke {name}",
      regionPins: "{count} peta ekosistem disematkan di dalamnya",
      biomeHints: "Petunjuk bioma",
      biomeHintsHelp: "Petunjuk saat ekosistem yang disematkan di sini tidak cocok dengan biomanya menurut aturan Bumi. Matikan untuk tempat dengan aturan lain; region di dalamnya ikut, kecuali Anda menyalakannya lagi di sana.",
      biomeHintsInherited: "Mati karena petunjuk bioma di {name} dimatikan",
      biomeHintsOffHere: "Petunjuk bioma mati",
      biomeHintsOnHere: "Petunjuk bioma menyala di sini",
      biomeHintsOverride: "Menyala di sini, walau petunjuk bioma di {name} dimatikan",
      deleteRegionWithInnerConfirm: "Hapus region \"{name}\" beserta {count} region lebih kecil di dalamnya? Peta ekosistemnya tetap disimpan.",
      biomesFromImage: "Ambil bioma dari gambar",
      imageColorsIntro: "Pilih bioma untuk setiap warna gambar. Bioma yang sudah dilukis akan diganti; Anda bisa membatalkannya.",
      imageColor: "Warna ({share}% peta)",
      imageTransparent: "Transparan ({share}% peta)",
      applyBiomes: "Terapkan",
      hintBiomeHabitat: "Tipe habitat “{value}” tidak cocok dengan bioma tempat peta ini disematkan: {biome} ({place}). Pindahkan pin, atau ubah tipe habitatnya.",
      hintBiomeTemperature: "Suhu {value} tidak biasa untuk {biome} ({place}), yang suhunya {range}.",
      biomeRange_ice: "di bawah 0 °C setiap bulan",
      biomeRange_tundra: "rata-rata di bawah sekitar 3 °C",
      biomeRange_taiga: "rata-rata di bawah sekitar 3 °C",
      biomeRange_temperate: "rata-rata sekitar 5–20 °C",
      biomeRange_tropicalRainforest: "rata-rata sekitar 20–30 °C",
      biomeRange_savanna: "18 °C atau lebih setiap bulan",
      biomeRange_mangrove: "umumnya tumbuh di laut yang musim dinginnya sekitar 20 °C atau lebih",
      hintBiomeClimate: "“{value}” tidak biasa untuk {biome} ({place}): {reason}",
      biomeReason_dry: "hutan hujan dan lahan basah basah sepanjang tahun.",
      biomeReason_wet: "gurun menerima hujan kurang dari sekitar 250 mm per tahun.",
      biomeReason_cold: "bioma tropis tetap hangat sepanjang tahun.",
      biomeReason_hot: "lapisan es kutub dan tundra tetap dingin sepanjang tahun.",
      biomeReason_frost: "mangrove tidak tahan suhu beku.",
      lightReason_none: "tanpa cahaya tidak ada fotosintesis. Jaring makanan dalam gelap bergantung pada kemosintesis, seperti di ventilasi hidrotermal, atau pada makanan dari luar, seperti di gua.",
      lightReason_bio: "bioluminesensi mengubah energi kimia yang sudah dimiliki organisme menjadi cahaya, jadi tidak menambah energi baru ke jaring makanan.",
      lightReason_moon: "cahaya bulan adalah pantulan cahaya matahari, ratusan ribu kali lebih redup daripada sinar matahari langsung (sekitar 0,1 lux dibanding 100.000 lux), jauh terlalu sedikit untuk fotosintesis.",
      lightReason_heat: "pendar batu panas atau api sebagian besar berupa inframerah dan sangat lemah. Bakteri dari ventilasi laut dalam adalah organisme pertama yang diketahui berfotosintesis dengan cahaya seperti itu.",
      lightReason_glow: "pendar kristal, mineral, atau langit jauh lebih redup daripada sinar matahari, terlalu sedikit untuk fotosintesis.",
      hintPlanetWide: "{name} di ekosistem ini berbeda dari nilai Dunia. Nilai ini sama di seluruh satu planet: ubah di bagian Dunia, kecuali peta ini berada di dunia lain.",
      startWith: "Mulai dengan",
      startEmpty: "Kosong",
      startEmptyDescription: "Satu peta kosong.",
      create: "Buat",
      addTemplate: "Tambahkan peta",
      otherTabTitle: "Terbuka di tab lain",
      otherTabText: "MOTD Ecosystem Map sekarang terbuka di tab lain. Tab ini sudah menyimpan pekerjaan Anda lalu berhenti, supaya kedua tab tidak saling menimpa atau saling mengeluarkan dari sinkron.",
      useHere: "Pakai di tab ini",
      syncSignedOutUnexpected: "Anda keluar otomatis pada {time}: {reason} Proyek Anda tetap ada di perangkat ini; masuk lagi untuk melanjutkan sinkron.",
      reasonTokenReused: "login diperbarui di dua tempat sekaligus (biasanya dua tab terbuka), jadi server mengakhirinya demi keamanan.",
      reasonSessionGone: "server tidak lagi mengenali login ini.",
      reasonSessionExpired: "login sudah mencapai batas waktunya.",
      reasonOther: "server menolak memperbarui login ({code}).",
      reasonUnknown: "login tidak bisa diperbarui.",
      templateIntro: "Peta dari template ditambahkan sebagai tab baru di \"{project}\". Template-nya sendiri tidak pernah berubah.",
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
      language: "Bahasa",
      canvasLabel: "Kanvas peta ekosistem",
      zoomControls: "Kontrol zoom",
      zoomIn: "Perbesar",
      zoomOut: "Perkecil",
      zoomReset: "Atur ulang",
      selectedOrganism: "Organisme Terpilih",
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
    root.querySelectorAll("[data-i18n-title]").forEach((element) => {
      element.setAttribute("title", t(element.dataset.i18nTitle));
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
