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
- Describe what each world is like (oxygen, gravity, temperature, light, terrain…) in the **World** section, with Earth values for comparison, and what is different in each map.
- Add organisms, creatures, plants, parasites, decomposers, and apex threats.
- Connect them with relationships like eats, infects, hosts, protects, and competes with. Each relationship type has its own line colour (eats red, infects orange, pollinates yellow, hosts purple, competes with blue, protects green) and its own line pattern (solid, dashed, dotted, dash-dot, dash-dot-dot, double dash), shown in the legend. The patterns keep the lines apart for colour-blind viewers and when labels are off.
- Drag organisms around the map to arrange your ecosystem (they snap into line with each other), or let **Tidy map** line them up by role with fewer crossing lines.
- Click an organism to edit it in its own window.
- Add creature images. They are shrunk to at most 1024 px (WebP) before saving, so storage and sync stay small.
- Start a new project from a template, or add a template's maps to the open project with **Template** (for now: *The World of Ant*). More templates can be added in `templates.js`.
- Get deleted projects, maps and organisms back from the **Trash** for 30 days.
- Fold each sidebar section open or closed, and hide either sidebar to work on the canvas alone.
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

## World

The **World** section of the menu describes the open project's world and the open map:

- **Whole world**: a description and properties that hold everywhere in the project, for example
  oxygen, gravity, day length or light source. **+ Add property** offers 16 suggestions, or
  **Other** for a property with your own name. Each suggestion shows the Earth value in grey for
  comparison. × removes a property.
- **Map: <name>**: what is different in the open map. Every world property is listed; an empty
  field (dashed, the world value in grey) uses the world value, and typing a value overrides it for
  this map only. **↺** goes back to the world value. Properties only this map has can be added too.

Everything is saved as you type, synced like the rest, copied by **Duplicate** and kept in exported
files. The Earth values come from:

| Property | Earth value | Source |
| --- | --- | --- |
| Oxygen (O₂) | 20.95% of dry air | [NOAA JetStream: atmosphere](https://www.noaa.gov/jetstream/atmosphere), [Britannica: air](https://www.britannica.com/science/air) |
| Carbon dioxide (CO₂) | about 427 ppm (2025) | [WMO: greenhouse gas levels](https://wmo.int/news/media-centre/greenhouse-gas-levels-once-again-reach-record-high) (426.8 ppm, global average 2025) |
| Air pressure, gravity, temperature, day length, year length, axial tilt | 1014 mb; 9.8 m/s²; 15 °C average; 24 h; 365.24 days (tropical year); 23.44° | [NASA Earth Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) |
| Water cover | 71% of the surface | [USGS: How much water is there on Earth?](https://www.usgs.gov/water-science-school/science/how-much-water-there-earth) |
| Salinity | about 35 g/kg in the oceans | [NOAA JetStream: sea water](https://www.noaa.gov/jetstream/ocean/sea-water) |
| Dissolved oxygen | depends on temperature: cold water holds more | [USGS: temperature affects dissolved oxygen](https://www.usgs.gov/media/images/temperature-affects-dissolved-oxygen-concentrations) |

To change a suggestion, edit `WORLD_PRESETS` in `app.js` and its `prop_…` / `earth_…` texts in
`i18n.js`.

### World hints

Under the World section, and in **Worldbuilding checks** with a **World** tag, the app gives hints
when the open map's conditions (its own value, else the world's) are far from what life on Earth
copes with, or do not fit its organisms. They are hints, not rules: a speculative world may break
them on purpose, but then it is worth saying how. Numbers are read from what you type
("30%", "0,8 g", "10–30 °C", "140 °F", "40.000 ppm"); text the app cannot read gives no hint.

| Hint when | Why | Source |
| --- | --- | --- |
| Oxygen below 16% | Plant material hardly ignites; fire is greatly suppressed below about 18.5% and needs at least about 15% | [Belcher & McElwain's ignition experiments (summary on PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3012516), [Vitali et al. 2022, Nature Communications](https://www.nature.com/articles/s41467-022-35081-z) |
| Oxygen above 25% | Fires start more easily; the upper limit for forests is uncertain, between 25 and 35% or higher | [Vitali et al. 2022](https://www.nature.com/articles/s41467-022-35081-z) |
| CO₂ from 4% (40,000 ppm) | Immediately dangerous to life or health for humans (NIOSH IDLH) | [NIOSH IDLH: carbon dioxide](https://www.cdc.gov/niosh/idlh/124389.html) |
| Temperature averaging above 50 °C | Long treated as the upper limit for animals (the Pompeii worm dies at 50–55 °C); microbes grow up to 122 °C | [Ravaux et al. 2013, PLOS ONE](https://pmc.ncbi.nlm.nih.gov/articles/PMC3667023) |
| Temperature always below 0 °C | Fresh water freezes at 0 °C | |
| Dissolved oxygen below 2 mg/L (with animals on the map) | NOAA's threshold for hypoxia ("dead zone"), too little oxygen for most aquatic life | [NOAA: what is a dead zone?](https://oceanservice.noaa.gov/facts/deadzone.html), [NOAA AOML: hypoxia](https://www.aoml.noaa.gov/ocd/ocdweb/ESR_GOMIEA/hypoxia.html) |
| No light, and a producer whose name or notes name no other energy source (chemosynthesis, vents, minerals, sulfur…) | Food webs without light run on chemosynthesis, as at hydrothermal vents | [NOAA Ocean Exploration: chemosynthesis](https://oceanexplorer.noaa.gov/edu/materials/chemosynthesis-fact-sheet.pdf) |
| A map's gravity, day length, year length or axial tilt differs from the world's | These are the same everywhere on one planet | |
| Nothing filled in yet | A reminder that the World section exists | |

The checks are in `worldHints()` in `app.js`; the texts are the `hint…` keys in `i18n.js`.

## Layout

- The menu on the left has five sections (Projects, World, Ecosystem map, Add organism, Add relationship);
  each folds open or closed when you click its title. The app remembers which sections are open.
- **« Hide menu** hides the menu so the canvas fills the screen; **» Menu** on the canvas brings it back.
- **Moving and panning** never mix: pressing on an organism and dragging moves only that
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
can also fill in the **World** section (`world` for the project, `habitat` per map). The comment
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
