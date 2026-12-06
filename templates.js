/*
 * MOTD Ecosystem Map — project templates
 *
 * "New project" can start from any template in TEMPLATES, and "Template" in the Projects panel adds
 * a copy of a template's maps to the open project; the template itself never changes.
 *
 * To add a template, copy the "ant-world" block and change it:
 *   - id:          a unique, unchanging key (letters, digits, dashes)
 *   - name, description, map names, organism names and notes: one text per language
 *     ({ en, id }). A language that is missing falls back to English.
 *   - organisms:   key (unique inside the map), role (producer, herbivore, predator, parasite,
 *                  decomposer, apex), x and y in canvas pixels (canvas is 3200 × 2200)
 *   - links:       source and target are organism keys; type is one of eats, pollinates, hosts,
 *                  infects, "competes with", protects
 *   - world (optional, for the project) and habitat (optional, per map): { description, properties }
 *                  where each property is { key, value } and key is one of WORLD_PRESETS (world) or ECOSYSTEM_PRESETS (habitat) in app.js
 *                  (world: oxygen, carbonDioxide, pressure, gravity, temperature, dayLength,
 *                  yearLength, axialTilt, light, waterCover, salinity, humidity, terrain, climate,
 *                  soil; habitat: habitatType, location, energySource, light, temperature, humidity,
 *                  water, dissolvedOxygen, salinity, terrain, soil, depthAltitude, size, climate).
 *                  Texts are { en, id } like everything else.
 */
const Templates = (() => {
  const TEMPLATES = [
    {
      id: "ant-world",
      name: { en: "The World of Ant", id: "The World of Ant" },
      description: {
        en: "Far-future ant descendants farming fungus underground, with parasites and a colony-sized horror.",
        id: "Keturunan semut di masa depan yang bertani jamur di bawah tanah, lengkap dengan parasit dan makhluk horor seukuran koloni.",
      },
      maps: [
        {
          name: { en: "Underground nest", id: "Sarang bawah tanah" },
          habitat: {
            description: {
              en: "Deep tunnels and fungus chambers with no light. Mineral vents supply the energy.",
              id: "Terowongan dalam dan ruang jamur tanpa cahaya. Celah mineral memasok energinya.",
            },
            properties: [
              { key: "light", value: { en: "None: the food chain runs on chemosynthesis", id: "Tidak ada: rantai makanan bergantung pada kemosintesis" } },
              { key: "humidity", value: { en: "High", id: "Tinggi" } },
            ],
          },
          organisms: [
            {
              key: "fungalTower", role: "producer", x: 420, y: 420,
              name: { en: "Fungal Tower", id: "Menara Jamur" },
              notes: {
                en: "Chemosynthetic fungal pillars that feed on mineral vents and lightless moisture.",
                id: "Pilar jamur kemosintetik yang hidup dari celah mineral dan kelembapan tanpa cahaya.",
              },
            },
            {
              key: "amberAphid", role: "herbivore", x: 980, y: 780,
              name: { en: "Amber Aphid Herd", id: "Kawanan Kutu Daun Amber" },
              notes: {
                en: "Soft-bodied grazers farmed by ant descendants for sweet resin secretions.",
                id: "Perumput bertubuh lunak yang diternakkan keturunan semut demi sekresi resin manis.",
              },
            },
            {
              key: "glassAnt", role: "predator", x: 1540, y: 470,
              name: { en: "Glass-Mandible Ant", id: "Semut Rahang Kaca" },
              notes: {
                en: "Fast tunnel hunter with transparent cutting jaws and vibration tracking.",
                id: "Pemburu terowongan yang cepat dengan rahang pemotong transparan dan pelacak getaran.",
              },
            },
            {
              key: "sporeWasp", role: "parasite", x: 1980, y: 940,
              name: { en: "Spore Wasp", id: "Tawon Spora" },
              notes: {
                en: "Injects larvae into aphid herds, then spreads mind-altering spores.",
                id: "Menyuntikkan larva ke kawanan kutu daun, lalu menyebarkan spora pengubah pikiran.",
              },
            },
            {
              key: "boneMold", role: "decomposer", x: 1220, y: 1390,
              name: { en: "Bone Mold", id: "Jamur Tulang" },
              notes: {
                en: "Breaks down dead shells and returns calcium to the fungal towers.",
                id: "Menguraikan cangkang mati dan mengembalikan kalsium ke menara jamur.",
              },
            },
            {
              key: "hollowQueen", role: "apex", x: 2180, y: 350,
              name: { en: "The Hollow Queen", id: "Ratu Hampa" },
              notes: {
                en: "A colony-sized horror organism that imitates ant pheromones to control wars.",
                id: "Organisme horor seukuran koloni yang meniru feromon semut untuk mengendalikan perang.",
              },
            },
          ],
          links: [
            { source: "amberAphid", target: "fungalTower", type: "eats" },
            { source: "glassAnt", target: "amberAphid", type: "eats" },
            { source: "sporeWasp", target: "amberAphid", type: "infects" },
            { source: "boneMold", target: "glassAnt", type: "eats" },
            { source: "hollowQueen", target: "glassAnt", type: "hosts" },
          ],
        },
      ],
    },
  ];

  function text(value, language) {
    if (typeof value === "string") return value;
    return (value && (value[language] || value.en)) || "";
  }

  // Templates as shown in the picker, in the given language.
  function list(language) {
    return TEMPLATES.map((template) => ({
      id: template.id,
      name: text(template.name, language),
      description: text(template.description, language),
      mapCount: template.maps.length,
      organismCount: template.maps.reduce((sum, map) => sum + map.organisms.length, 0),
    }));
  }

  function sheet(source, language) {
    if (!source) return undefined;
    return {
      description: text(source.description, language),
      properties: (source.properties || []).map((property) => ({ key: property.key, value: text(property.value, language) })),
    };
  }

  // A fresh copy of a template: { name, maps: [{ name, data: { organisms, links } }] } with new ids.
  function build(templateId, language, createId) {
    const template = TEMPLATES.find((item) => item.id === templateId) || TEMPLATES[0];
    return {
      name: text(template.name, language),
      maps: template.maps.map((map) => {
        const ids = {};
        const organisms = map.organisms.map((organism) => {
          ids[organism.key] = createId();
          return {
            id: ids[organism.key],
            name: text(organism.name, language),
            role: organism.role,
            notes: text(organism.notes, language),
            x: organism.x,
            y: organism.y,
            imageId: "",
          };
        });
        const links = map.links
          .filter((link) => ids[link.source] && ids[link.target])
          .map((link) => ({ id: createId(), source: ids[link.source], target: ids[link.target], type: link.type }));
        return { name: text(map.name, language), data: { organisms, links, habitat: sheet(map.habitat, language) } };
      }),
      world: sheet(template.world, language),
    };
  }

  return { list, build, DEFAULT_ID: TEMPLATES[0].id };
})();
