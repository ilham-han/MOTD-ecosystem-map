# MOTD Ecosystem Map

A browser app for building speculative evolution and alien horror ecosystem maps.

## Open the app

On Windows, double-click:

```text
Open MOTD Ecosystem Map.cmd
```

On any system, open `index.html` in your browser. No install or internet connection is needed.

## Publish online

See `DEPLOY.md` for simple Netlify, GitHub Pages, and Vercel publishing steps.

## What you can do

- Keep several worldbuilding projects side by side (for example *The World of Ants* and *Subnautica*).
- Give each project several ecosystem maps (for example *Nest*, *Surface forest*, *Lost River*) and switch between them with tabs.
- Draw a **World map** of the whole world: paint biomes (and rename them), generate one (Pangea, Continents, Archipelago, Island), or upload your own map image and turn its colours into biomes; shape it with natural patches (forests, seas, deserts), mountain ranges, rivers, polar ice caps and biomes worked out from the climate; add names, cut out **regions** (and regions inside regions) for more detail, drawn as illustrated maps (parchment, clean or watercolour, with a compass rose), and pin ecosystem maps where they live, with hints when an ecosystem does not fit its biome.
- Describe the whole world (oxygen, gravity, day length, climate…) in the **World** section, with Earth values for comparison, and each map's own ecosystem (habitat type, energy source, light, water…) in the **Ecosystem map** section. Hints point out conditions that life as we know it would struggle with; each can be ignored.
- Add organisms, creatures, plants, parasites, decomposers, and apex threats.
- Connect them with relationships like eats, infects, hosts, protects, and competes with. Each relationship type has its own line colour (eats red, infects orange, pollinates yellow, hosts purple, competes with blue, protects green) and its own line pattern (solid, dashed, dotted, dash-dot, dash-dot-dot, double dash), shown in the legend. The patterns keep the lines apart for colour-blind viewers and when labels are off.
- Drag organisms around the map to arrange your ecosystem (they snap into line with each other), or let **Tidy map** line them up by role with fewer crossing lines.
- Click an organism to edit it in its own window.
- Add creature images. They are shrunk to at most 1024 px (WebP) before saving, so storage and sync stay small.
- Start a new project from a template, or add a template's maps to the open project with **Template** (for now: *The World of Ant*). More templates can be added in `templates.js`.
- Get deleted projects, maps and organisms back from the **Trash** for 30 days.
- Open the sidebar section you need (they all start closed), and hide either sidebar to work on the canvas alone.
- Export a project (all its maps) as JSON and import it again later, or import a single map into the current project.
- Optional cloud sync between your devices, see `SYNC_SETUP.md`.

## Languages

Pick a language from the **Language** menu in the top bar: **English** or **Bahasa Indonesia**.

- On the first visit the app uses the browser's language when it is supported, otherwise English.
- The choice is remembered in the browser (`localStorage`).
- Link straight to a language with `?lang=`, for example `index.html?lang=id`.
- Your organisms keep the names and notes you typed. A **Template** is copied in the language that is active when you create the project.
- Saved maps and exported JSON store roles and relationships as English keys (`producer`, `eats`, ...), so a file made in one language opens in the other.
- Native browser controls such as the file picker ("Choose File") follow the browser's own language, not this menu.

Only reviewed languages are switched on. Draft translations for Simplified Chinese, Spanish, French,
German, Brazilian Portuguese, Russian, Arabic (right-to-left), Hindi, Japanese and Korean exist but
have not been checked by a native speaker. They are kept in git history (commit `8fa68f4`, `i18n.js`)
and the layout already supports right-to-left scripts.

### Add or restore a translation

All text lives in `i18n.js`. English (`en`) is the reference.

1. Copy the `en` block (or restore a draft from commit `8fa68f4`), give it the language code, and translate the values. Keep `{organisms}` and `{links}` as they are.
2. Add the language to `LANGUAGES` at the top of the file with its native name and `dir` (`"rtl"` for right-to-left scripts).
3. Have a native speaker review it before publishing. A key missing in a language falls back to English, so a partial translation never breaks the page.

## Projects, maps and saving

One **project** is one worldbuilding world. A project holds one or more **ecosystem maps**.

**Projects panel** (top of the menu), most recently edited first:

- **New project** opens a dialog: a name and what to start with, **Empty** (one empty map) or one of
  the templates. Nothing is created until **Create**. The suggested name gets a number when it is
  already used.
- **Template** adds the maps of a ready-made world to the open project as new map tabs. The template
  itself never changes, so you can use it as often as you like.
- **Rename** changes the name of the open project (only when you press **Save**).
- **Duplicate** copies the whole project with all its maps.
- **Delete project** moves the project, with all its maps, to the trash.
- **Trash** (with the number of items) lists deleted projects, maps and organisms. **Restore** brings one back (a map also brings back its project when that was deleted too); **Delete forever** and **Empty trash** remove them for good. Items are removed for good automatically after 30 days. A restored organism comes back with its relationships; a relationship to an organism that is still in the trash returns when that one is restored. With cloud sync on, the trash is the same on all your devices.
- **Export project** downloads all maps of the project as one JSON file (images included).
  **Import project** turns such a file into a new project. Files from earlier versions also work.

**Map tabs** (above the canvas) switch between the maps of the open project; **+ New map** asks for a
name and adds one. Double-click a tab to rename that map.
The **Ecosystem map** panel:

- **Rename map** opens a dialog, like **Rename** for a project: nothing changes until you press **Save**.
- **Duplicate map**, **Import map** (a map file into the open project), **Clear map** (its organisms go
  to the trash) and **Delete map** (to the trash). **Delete** in the organism window also moves it to the trash.
- **Tidy map** puts every organism in a column for its role, in the same order as new organisms are
  placed: the food chain from producers to apex threats, then parasites and decomposers at the end,
  since they feed on many levels of the chain (roles with no organisms take no space).
  Inside a column, organisms linked to each other are kept at similar heights, and a short search
  shifts columns and swaps neighbours so that fewer lines cross and no line runs hidden behind a card,
  where it can. On a map you drag by hand it is a starting point: tidy, then fine-tune.

Undo (the **↶** button next to the zoom buttons, or `Ctrl+Z` / `Cmd+Z`) works per map, while that map
stays open. The button is there for phones and tablets, which have no `Ctrl+Z`.

Everything is saved automatically in this browser with IndexedDB (falling back to `localStorage`,
about 5 MB, where IndexedDB is unavailable). Without cloud sync, saved projects belong to one browser
on one site address. Use **Export project** to back up or move a world.

Data from earlier versions is moved over on first load: each old project becomes a project with one
"Main map", and a map from the single-map version becomes the project "My first world".

## World and ecosystem

Two sheets describe where the organisms live. Both have a description and properties: **+ Add
property** offers suggestions, or **Other** for a property with your own name; × removes one.

- **World** (its own menu section) is global: what the open project's world is like everywhere,
  the same for all its maps. Suggestions: oxygen, carbon dioxide, air pressure, gravity,
  temperature, day length, year length, axial tilt, light source, water cover, salinity, humidity,
  terrain, climate and soil. Each shows the Earth value in grey for comparison.
- **About this ecosystem** (at the top of the **Ecosystem map** section) is the open map's own
  place: habitat type, location, energy source (the base of the food web), light, temperature,
  humidity, water, dissolved oxygen, salinity, terrain, soil, depth or altitude, size and climate.
  An empty field shows the World value in grey, else an example. Where both sheets have the same
  property (temperature, light…), the ecosystem's value counts for that map.

Everything is saved as you type, synced like the rest, copied by **Duplicate** and kept in exported
files (`world` on the project, `habitat` on each map). Maps made with the earlier "This map" view of
the World section keep their values; they now show under **Ecosystem map**. The Earth values come
from:

| Property | Earth value | Source |
| --- | --- | --- |
| Oxygen (O₂) | 20.95% of dry air | [NOAA JetStream: atmosphere](https://www.noaa.gov/jetstream/atmosphere), [Britannica: air](https://www.britannica.com/science/air) |
| Carbon dioxide (CO₂) | about 427 ppm (2025) | [WMO: greenhouse gas levels](https://wmo.int/news/media-centre/greenhouse-gas-levels-once-again-reach-record-high) (426.8 ppm, global average 2025) |
| Air pressure, gravity, temperature, day length, year length, axial tilt | 1014 mb; 9.8 m/s²; 15 °C average; 24 h; 365.24 days (tropical year); 23.44° | [NASA Earth Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) |
| Water cover | 71% of the surface | [USGS: How much water is there on Earth?](https://www.usgs.gov/water-science-school/science/how-much-water-there-earth) |
| Salinity | about 35 g/kg in the oceans | [NOAA JetStream: sea water](https://www.noaa.gov/jetstream/ocean/sea-water) |
| Dissolved oxygen | depends on temperature: cold water holds more | [USGS: temperature affects dissolved oxygen](https://www.usgs.gov/media/images/temperature-affects-dissolved-oxygen-concentrations) |

To change the suggestions, edit `WORLD_PRESETS` / `ECOSYSTEM_PRESETS` in `app.js` and their
`prop_…`, `earth_…` and `ex_…` texts in `i18n.js`. Keep a key in `PRESET_KEYS` even when you take it
off both lists, or values already saved under it are dropped.

### Hints

Under World and Ecosystem map, and in **Worldbuilding checks** with a **World** or **Ecosystem**
tag, the app gives hints when the open map's conditions (the ecosystem's value, else the world's)
are far from what life on Earth copes with, or do not fit its organisms. A hint shows in the
section its value comes from. They are hints, not rules: a speculative world may break them on
purpose, but then it is worth saying how.

- **Ignore** hides a hint in that section and in the checks window. It is saved with the world or
  the map, so it stays hidden on other devices too. Changing the value brings the hint back.
- **Show ignored hints (N)** brings the ignored ones back.

Numbers are read from what you type ("30%", "0,8 g", "10–30 °C", "140 °F", "40.000 ppm", "6 kPa",
"14 days", "177°"); text the app cannot read gives no hint.

| Hint when | Why | Source |
| --- | --- | --- |
| Oxygen below 16% | Plant material hardly ignites; fire is greatly suppressed below about 18.5% and needs at least about 15% | [Belcher & McElwain's ignition experiments (summary on PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3012516), [Vitali et al. 2022, Nature Communications](https://www.nature.com/articles/s41467-022-35081-z) |
| Oxygen above 25% | Fires start more easily; the upper limit for forests is uncertain, between 25 and 35% or higher | [Vitali et al. 2022](https://www.nature.com/articles/s41467-022-35081-z) |
| CO₂ from 4% (40,000 ppm) | Immediately dangerous to life or health for humans (NIOSH IDLH) | [NIOSH IDLH: carbon dioxide](https://www.cdc.gov/niosh/idlh/124389.html) |
| Air pressure below 0.062 atm (6.3 kPa; read from atm, kPa, hPa, mbar, bar, psi, mmHg, Pa) | The Armstrong limit: water boils at 37 °C, body temperature | [Armstrong limit](https://en.wikipedia.org/wiki/Armstrong_limit) |
| Gravity above 1.5 g (read from g or m/s²) | Climate-model study: plants grow shorter on heavier planets; by the square-cube law bones must thicken faster than the body grows | [Planetary mass, vegetation height and climate, Int. J. Astrobiology](https://www.cambridge.org/core/journals/international-journal-of-astrobiology/article/planetary-mass-vegetation-height-and-climate/74030A58F13A40F31F7D00DCFD12B5AF), [Galileo's scaling argument (UVa lecture)](https://galileoandeinstein.phys.virginia.edu/lectures/scaling.html) |
| Gravity at or below 0.4 g | Mars (0.38 g) lost most of its atmosphere to space; the solar wind stripped it, without a global magnetic field to shield it | [NASA Mars Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html), [NASA: MAVEN on Mars' lost atmosphere](https://www.nasa.gov/press-release/nasas-maven-reveals-most-of-mars-atmosphere-was-lost-to-space) |
| Day length above 72 hours (read from hours or days) | Long days and nights give large temperature swings; the Moon goes from about 127 °C to −173 °C. The 72-hour threshold (three Earth days) is this app's choice, not a scientific limit: no source found gives one | [CSIRO: Moon facts](https://www.csiro.au/en/news/all/articles/2026/moon-facts) |
| Axial tilt below 5° (177° counts as 3°) | Seasons come from axial tilt; with almost none, climate depends on latitude alone | [NASA Space Place: what causes the seasons?](https://spaceplace.nasa.gov/seasons/) |
| Axial tilt above 54° | The poles receive more sunlight over a year than the equator; models give ice belts at the equator instead of polar caps | [Ferreira et al. 2014, Icarus (MIT)](https://pog.mit.edu/src/ferreira_climate_high_obliquity_2014.pdf), [Rose et al. 2017, ApJ](https://doi.org/10.3847/1538-4357/AA8306) |
| Temperature averaging above 50 °C | Long treated as the upper limit for animals (the Pompeii worm dies at 50–55 °C); microbes grow up to 122 °C | [Ravaux et al. 2013, PLOS ONE](https://pmc.ncbi.nlm.nih.gov/articles/PMC3667023) |
| Temperature always below 0 °C | Fresh water freezes at 0 °C | |
| Dissolved oxygen below 2 mg/L (with animals on the map) | NOAA's threshold for hypoxia ("dead zone"), too little oxygen for most aquatic life | [NOAA: what is a dead zone?](https://oceanservice.noaa.gov/facts/deadzone.html), [NOAA AOML: hypoxia](https://www.aoml.noaa.gov/ocd/ocdweb/ESR_GOMIEA/hypoxia.html) |
| The light source cannot power photosynthesis (see the list below), Energy source names no other energy, and a producer's name or notes name none either. The hint names those producers | Photosynthesis, the usual base of a food web, runs on starlight: plants use light of 400–700 nm | [Photosynthetically active radiation](https://en.wikipedia.org/wiki/Photosynthetically_active_radiation) |
| ↳ No light ("none", "tidak ada", just "dark" / "gelap", "total darkness", "gelap gulita"…; a passing "dark winters" does not count) | Food webs in the dark run on chemosynthesis, as at hydrothermal vents, or on food from outside, as in caves (bat guano, plant debris) | [NOAA Ocean Exploration: chemosynthesis](https://oceanexplorer.noaa.gov/edu/materials/chemosynthesis-fact-sheet.pdf), [Bracken Bat Cave food web study](https://digital.library.txstate.edu/handle/10877/2514) |
| ↳ Only bioluminescence (also glowing fungi, fireflies) | Light made by a chemical reaction in the organism, from its own chemical energy: no new energy | [NOAA Ocean Exploration: bioluminescence](https://oceanexplorer.noaa.gov/edu/materials/bioluminescence-fact-sheet.pdf) |
| ↳ Only moonlight | Full moon about 0.05–0.3 lux against about 100,000 lux of sunlight | [Orders of magnitude (illuminance)](https://en.wikipedia.org/wiki/Orders_of_magnitude_(illuminance)) |
| ↳ Only the glow of lava, fire or vents | Faint and mostly infrared; GSB1, a bacterium from a deep-sea vent, is the first organism known to photosynthesise with geothermal light | [Beatty et al. 2005, PNAS](https://pmc.ncbi.nlm.nih.gov/articles/PMC1166624) |
| ↳ Only glowing crystals, minerals or aurora | Far dimmer than sunlight | |
| A map's gravity, day length, year length or axial tilt differs from the world's (older maps only) | These are the same everywhere on one planet | |
| Nothing filled in yet | A reminder that the World section exists | |

Light that names a sun or star ("sun", "red dwarf", "matahari", "bintang") counts as usable, also next to
other light ("dim red sun and bioluminescent fungi"). Energy that is not light: chemosynthesis, vents,
minerals, sulfur, methane, hydrogen, or food from outside (marine snow, carrion, whale fall, guano,
dung, leaf litter, detritus, "washed in", "from above", and their Indonesian words). The patterns are
`STAR_LIGHT`, `LIGHT_KINDS` and `OTHER_ENERGY` in `app.js`.

The checks are in `worldHints()` in `app.js`; the texts are the `hint…` keys in `i18n.js`.

## World map and regions

The first tab, **🌍 World map**, shows the project's world as a map, one level above the ecosystem
maps: **world map → region → smaller region … → ecosystem map**.

The map takes the whole workspace: its tools are in the **Map tools** panel on the right (map and
view, tools, the chosen tool's settings, climate and landscape, generate, map image), and the left
menu is hidden while the world map is open. **» Menu** on the map's edge brings the menu back;
**»** in the panel hides the panel for even more room (**Map tools «** brings it back). Both
choices are remembered on this device; the ecosystem maps keep their own menu setting.
**⛶** in the panel opens the **full-screen editor**: only the map and its tools, over the whole
window (and the whole screen where the browser allows it); **✕** or Esc leaves it. The panel can
still be hidden there. The **Biomes ▾** legend folds to its title with a click, and stays folded.

**Brushes** at the top of the panel are one click per biome (mountains, forests, savanna, desert,
ice and snow, wetland and the rest, with your own names), plus **River** and, in regions,
**Sea ice**. A biome brush paints with **Paint**, or with **Fill** or **Natural shape** if one of
those is chosen.

- **Paint** with a biome brush (Alt+click picks the biome under the pointer), or **Fill** a connected
  area. 16 biomes: ocean, lake, ice, tundra, boreal forest, temperate forest, temperate rainforest,
  tropical rainforest, wetland, grassland, savanna, semi-arid, desert, mountains, mangrove and snow.
  **Ice** is glaciers, ice caps and sea ice; **Snow** is snow that lies all year on high ground, the
  nival zone above the permanent snow line
  ([Wikipedia: altitudinal zonation](https://en.wikipedia.org/wiki/Altitudinal_zonation)). Snow left
  long enough turns to firn and then glacier ice, which flows
  ([USGS: glacier ice](https://pubs.usgs.gov/of/2004/1216/f/f.html)). The legend
  lists the biomes on the map. Click a biome in the legend (or ✎ next to the brush) to give it your
  own name in this project, such as "Fungal marsh" for Wetland; write the original name to restore it.
- **Generate** makes a new world: *Pangea* (one supercontinent), *Continents*, *Archipelago*,
  *Single island* or *Empty ocean*. Each click gives a different one; ↶ goes back. Land comes from
  warped noise around a few centres; each land cell then gets a biome from a temperature (cooler
  towards the poles and higher up) and a moisture value (wetter near coasts), roughly after the
  Whittaker biome diagram, which places biomes by mean temperature and precipitation
  ([Biome: Whittaker classification](https://en.wikipedia.org/wiki/Biome), [SERC Carleton: climate and biomes](https://serc.carleton.edu/eslabs/weather/4a.html)).
  Mountains follow ridges; mangroves line warm, wet coasts, since they grow only in the intertidal
  zone of tropical and subtropical coasts and cannot survive freezing
  ([NOAA: mangroves](https://oceanservice.noaa.gov/facts/mangroves.html)). It is a quick start to
  paint over, not a climate model.
- **Upload map image** puts your own map (drawn by hand or in another tool, up to 2048 px) under the
  painted layer. On an empty world the grid first takes the image's shape, so it is not stretched.
  **Painted layer** sets how much of the paint shows; at 0 only the image shows.
- **Biomes from image** reads the image's main colours (each cell takes the most common colour of
  4×4 samples; shades closer than 48 in RGB count as one colour, so anti-aliased edges join their
  colour). Choose a biome for each colour; the colour along the map's edge and transparent parts
  start as Ocean, the others as the nearest biome colour. Then the pins read your map.
- **Label** adds a name on the map: drag to move, double-click to edit, right-click to remove.
- **Region**: drag a rectangle over the world map, or over a region, to make a more detailed map of
  that part (2–12 times larger). It starts as an enlarged copy of its parent there, with the names
  inside it and the matching part of the uploaded image, and is then painted on its own. Without an
  image the borders get wavier for detail; over an image they stay where the image has them.
  Regions show as dashed boxes on their parent; click one to open it, pick it in the list at the
  left of the toolbar (indented under its parent), or go up with ↑. The title shows the path,
  e.g. *World map › Hydrania › Lake district*. Deleting a region deletes the regions inside it.
  Pins inside the rectangle move into the new region; the ecosystem's **location** becomes the
  region's name if it was empty or still the parent region's name. A region's box shows 📍 and how
  many ecosystem maps are pinned inside it (smaller regions included).
- **Ecosystem pin**: click where an ecosystem lives and choose one of the project's ecosystem maps,
  or make a new one. Its **habitat type** is filled in from the biome under the pin (and its
  **location** from the region), where those are still empty. Click a pin to open its ecosystem.
  A map has one pin per world or region map; the most detailed one counts for the hints below.
- **✦ Symbol** places a landmark drawn in ink: volcano, geyser, hot spring, cave, waterfall, reef,
  giant tree, oasis, crater, nesting ground, fossil site or spring. **Symbol size** sets how big
  (in map cells, so it grows with the map when you zoom). A new symbol is selected; click any symbol
  to select it, then **Turn** (in steps of 15°), **Mirror** or resize it in the panel (Esc or
  **Done** lets go). Drag a symbol to move it, right-click to remove it. A new region takes the
  symbols inside its rectangle, sized to look as big next to the region's map as they did next to
  its parent's (smaller when the region has fewer cells across), with their turn and mirroring. More: hydrothermal vent, sinkhole,
  colony mound, iceberg, tar pit and kelp forest.
  **Upload icon** adds your own picture (PNG, WebP or SVG; shrunk to 256 px) to the project's
  symbols, named as you like; rename or remove it there. Removing an icon removes its symbols from
  every map. Icons go with the project in export, import, duplicate and cloud sync.
- Drag (or the middle mouse button) moves the map; the wheel, a trackpad pinch and **+ / −** zoom
  smoothly toward the pointer. **↶** / Ctrl+Z undoes and **↷** / Ctrl+Y (or Ctrl+Shift+Z) redoes,
  also while a slider or list in the panel has the focus; a new edit clears what could be redone.

### Making landscapes

Besides **Paint** and **Fill**, these tools shape a map faster. Each can be undone.

| Tool | What it does |
|---|---|
| **⬭ Natural shape** | Drag a box: the chosen biome fills about that much, an ellipse with a warped, noisy edge. A forest, savanna or desert; with *Ocean* a sea or a bay cut into the land; with *Lake* a lake. |
| **⛰ Mountain range** | Unlike the *Mountains* brush, which paints exactly where you drag, this builds a range from a line. Drag a line along the range: mountains follow it with a winding crest, swelling and narrowing, tapered at both ends. **Width** sets how broad; **Snowy peaks** puts snow along the crest. |
| **〰 River** | *Click a source*: the river runs from there to the nearest sea, lake or river by the easiest way, going round mountains where it can, so a second river can join the first as a tributary. *Draw by hand*: drag from the source to the mouth. Rivers widen toward the mouth; **Width** sets how wide. **Rivers from mountains** starts several rivers at the edges of the mountains, farthest from the sea first (without mountains, on the land farthest from the sea). Right-click a river to remove it. |
| **🧊 Sea ice** (regions) | A brush that paints ice on the sea and lakes only (pack ice, frozen bays); the land stays. Sea ice forms on salty sea water, unlike glaciers and ice sheets, which come from snow on land ([NSIDC: fast ice](https://nsidc.org/learn/cryosphere-glossary/fast-ice)). |
| **Add poles** (world map) | Ice caps with a ragged edge on the land at the top and bottom of the world, with tundra beside them. The polar sea stays open on the world map; paint sea ice in a region. |
| **Biomes by climate** | Works out every land biome again, as **Generate** does: temperature from latitude (the middle of the world map is the equator; a region knows where it lies on the world), cooler next to mountains; moisture from noise, wetter near the sea, drier behind mountains (below); wetlands next to lakes and rivers; mangroves on warm, wet sea coasts. Mountains get snow above a snow line (below). Seas, lakes and mountain ranges stay. |

**Keep seas and lakes** (with Paint, Natural shape and Mountain range) changes land only.

Rivers are lines on top of the biome grid, stored per map with their points and width. The easiest
way is a least-cost path worked out from the water outward, lowest cost first, the idea behind
least-cost flow routing in GIS
([Esri: how Derive Continuous Flow works](https://pro.arcgis.com/en/pro-app/3.4/tool-reference/spatial-analyst/how-derive-continuous-flow-works.htm)).
The map has no heights, so mountains simply cost more to cross; rivers end where they meet other
water, as streams join and drain a watershed
([USGS: watersheds and drainage basins](https://www.usgs.gov/water-science-school/science/watersheds-and-drainage-basins)).
It is a drawing aid, not hydrology: it does not model rainfall or rivers that end inland.

**Wind and rain shadow.** The world has Earth's prevailing surface winds by latitude: trade winds
from the east up to 30°, westerlies from the west between 30° and 60°, polar easterlies beyond
([NOAA JetStream: global circulations](https://www.noaa.gov/jetstream/global/global-circulations),
[Britannica: atmospheric circulation](https://www.britannica.com/science/atmospheric-circulation)).
**Biomes by climate** makes the land downwind of a mountain range drier, fading over about ten
world cells, and the slopes facing the wind a little wetter: moist air rising over a range drops
its rain on the windward side and comes down dry on the other
([National Geographic: rain shadow](https://education.nationalgeographic.org/resource/rain-shadow/)).
The bands are fixed (no seasons, monsoons or local winds), and the strength of the effect is this
app's choice.

**Snow line.** The permanent snow line is highest in the tropics (roughly 4,500–5,700 m), lower
toward the poles and at sea level in the polar regions; near the coast, with more snowfall, it is
lower than inland ([Britannica: snow line](https://www.britannica.com/science/snow-line-topography),
[Wikipedia: snow line](https://en.wikipedia.org/wiki/Snow_line)). The map has no heights, so
**Biomes by climate** uses how far a cell lies inside a range as its height: ranges near the poles
are white to their foot, mid-latitude ranges only on their crests, tropical ones only where they
are very wide. Wetter ranges get a little more snow. Snow painted on the plain is not treated as a
mountain. Real snow lines also depend on the land around (the Tibetan Plateau raises it), which
this does not model.

### Region map style

A region (not the world map) is drawn as an illustrated map by default: biome colours softened on
paper, inked coasts with ripple lines offshore, rivers with inked banks, small symbols for each
biome (conifers, broadleaf and tropical trees, mangroves on stilt roots, peaks with a shaded side,
grass tufts, acacias, shrubs, dunes, reeds, waves), and a frame with a compass rose that shows the
region's prevailing wind. **Map style** in the toolbar chooses *Illustrated: parchment* (aged
paper), *Illustrated: clean* (no texture), *Illustrated: watercolour* (blotchy washes, darker
edges) or *Flat colours* as on the world map; **Compass rose and frame** hides or shows the
decoration. Symbols are placed the same way each time for a region, so they do not jump while
you paint. A new region keeps the parts of its parent's rivers inside it.
**Generate** removes the rivers, since they would not fit the new land.

### Biome hints

When an ecosystem map is pinned, Worldbuilding checks compare the ecosystem's own values (not the
world's, which describe the whole planet) with the biome under the pin. To allow for borders, a
hint needs every biome within two cells of the pin to disagree (for temperature and climate, sea
cells next to a land pin are left out: the sea does not change the land's climate).

| Check | Hint when | Source |
|---|---|---|
| Habitat type | it names a biome (English or Indonesian words, the biome's own name in the project) that does not fit, e.g. *desert* on a rainforest. Lakes, rivers, wetlands and mountains fit anywhere on land; neighbouring biomes (taiga–tundra, grassland–savanna, mangrove–sea/swamp/tropical forest…) fit each other; coast words (beach, estuary, lagoon) name no biome. | — |
| Temperature | the mean of the numbers (°F and K converted) is more than 5 °C outside the biome's usual range: tropical rainforest about 20–30 °C; temperate forests about 5–20 °C; tundra and taiga below about 3 °C; ice below 0 °C every month; savanna 18 °C or warmer every month; mangrove where the winter sea is about 20 °C or warmer (12.5–22 °C at its range limits). Other biomes are not checked (deserts can be hot or cold). | [EBSCO: biomes, definitions and determinants](https://www.ebsco.com/research-starters/earth-and-atmospheric-sciences/biomes-definitions-and-determinants), [Britannica: tropical rainforest](https://www.britannica.com/science/tropical-rainforest/Environment), [NOAA: Köppen classes](https://noaa.gov/node/10392), [Köppen table (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC9213215/table/Tab1), [Devaney et al. 2021 (mangrove range limits)](https://mural.maynoothuniversity.ie/16136/1/1-s2.0-S0272771420307460-main.pdf) |
| Climate, humidity | *dry/arid/kering* in a rainforest or wetland (a "dry season" alone is fine); *heavy rain/monsoon/hujan lebat* in a desert (under about 250 mm a year); *snow/frozen/beku* in a tropical rainforest, savanna or mangrove; *tropical/scorching/terik* on ice or tundra. | [USGS: what is a desert?](https://pubs.usgs.gov/gip/deserts/what), sources above |

The 5 °C margin and the word lists are this app's choices, made to avoid false alarms; the
ranges are textbook approximations of the Whittaker diagram, not hard limits.

For a place that follows other rules than Earth's (magic, another atmosphere), untick **Biome
hints** in the toolbar of that region, or of the world map for the whole world. Regions inside
follow it (the tooltip says which map decides), and its box on the parent shows 🔕. A smaller
region can have them on again, such as a "normal" valley inside a land of magic: tick the box
there and its box shows 🔔. The nearest setting decides. Only biome hints are turned off; the
other Worldbuilding checks stay.

The world map is saved in the project (as `atlas`, with the biome names), synced, copied by **Duplicate project** and kept
in exported files (images inline, pins by map position). The code is in `atlas.js`.

## Layout

- The menu on the left has five sections (Projects, World, Ecosystem map, Add organism, Add relationship);
  each folds open or closed when you click its title. All start closed when the app opens.
- **« Hide menu** hides the menu so the canvas fills the screen; **» Menu** on the canvas brings it back.
- **Moving and panning** never mix (and text on the map cannot be selected, so a move never drags a
  copy of it): pressing on an organism and dragging moves only that
  organism; pressing on the empty map and dragging only pans (the middle mouse button pans too).
  Nothing happens until the pointer has moved a few pixels, so a click stays a click. While you
  move an organism it snaps into line with others (same column, or the same top, middle or bottom)
  and a yellow guide shows what it lines up with; hold `Alt` to place it freely. Near the edge of
  the canvas the map scrolls along, so an organism can go anywhere in one move. One move is one
  undo step.
- Click an organism to open its window (name, role, notes, image, **Save**, **Delete**). Close it with
  **×** or `Esc`; dragging an organism does not open it. On phones it slides up from the bottom.
- **View** (top bar) switches on or off, like the View menu of a word processor:
  **Labels** (relationship names and organism notes on the map), **Legend**, and
  **Worldbuilding checks** (hints about what the ecosystem still lacks, in a window on the canvas).
  The choices are remembered.
- A new organism is placed in the column of its role (producers, herbivores, predators, apex
  threats, then parasites and decomposers, from left to right) in the first free spot, so organisms never land on top of each other. Drag to move them.
- **Fit all** (next to the zoom buttons) zooms and pans so every organism is in view, next to any open
  window, legend and zoom buttons rather than under them. A map that opens with all its organisms off
  screen does this by itself.
- The app works in one browser tab at a time. Opening it in a second tab makes the first one save,
  stop and show **Use in this tab**. Two tabs would otherwise overwrite each other's work and could
  end the cloud sync sign-in.

## Add a template

Templates live in `templates.js`. Copy the `ant-world` block, give it a new `id`, and write the name,
description, map names, organism names and notes in English (`en`) and Indonesian (`id`). A template
can also fill in **World** (`world`, for the project) and **About this ecosystem** (`habitat`, per map). The comment
at the top of the file lists the allowed roles, relationship types and world properties. The new template shows up in
the **Template** list straight away.

## Cloud sync (optional)

The sync button in the top bar keeps projects the same on all your devices once the site owner has
set up a free Supabase project (no paid plan needed). It is off by default. Setup, security notes and free-plan limits:
[`SYNC_SETUP.md`](SYNC_SETUP.md).

- Changes are saved in the browser first and uploaded a few seconds later, so the app works offline.
- When the same map was changed on two devices, the most recent save wins for that map.
- Sign in with the email and password of the one account you create in Supabase; the app has no sign-up.

## Good next features

- Add biome layers such as nest, canopy, cave, ocean, or alien ruins.
- Add creature cards with anatomy, behavior, weaknesses, and horror hooks.
- Export the map as an image for YouTube videos.
