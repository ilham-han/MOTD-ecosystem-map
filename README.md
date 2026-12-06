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
- Add organisms, creatures, plants, parasites, decomposers, and apex threats.
- Connect them with relationships like eats, infects, hosts, protects, and competes with.
- Drag nodes around the map to arrange your ecosystem.
- Edit selected organisms in the right inspector.
- Add creature images. They are shrunk to at most 1024 px (WebP) before saving, so storage and sync stay small.
- Start a new project from the World of Ant example.
- Export a project (all its maps) as JSON and import it again later, or import a single map into the current project.
- Optional cloud sync between your devices, see `SYNC_SETUP.md`.

## Languages

Pick a language from the **Language** menu in the top bar: **English** or **Bahasa Indonesia**.

- On the first visit the app uses the browser's language when it is supported, otherwise English.
- The choice is remembered in the browser (`localStorage`).
- Link straight to a language with `?lang=`, for example `index.html?lang=id`.
- Your organisms keep the names and notes you typed. "Load Ant World" loads the starter world in the current language.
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

**Projects panel** (top of the left sidebar), most recently edited first:

- **New project** starts a project with one empty map and puts the cursor in **Project name**.
- **Ant World example** starts a project from the example ecosystem.
- **Duplicate** copies the whole project with all its maps.
- **Delete project** asks for confirmation and deletes the project with all its maps.
- **Export project** downloads all maps of the project as one JSON file (images included).
  **Import project** turns such a file into a new project. Files from earlier versions also work.

**Map tabs** (above the canvas) switch between the maps of the open project; **+ New map** adds one.
The **Ecosystem map** panel renames, duplicates or deletes the open map, imports a map file into the
project, or clears the map. Undo (`Ctrl+Z` / `Cmd+Z`) works per map, while that map stays open.

Everything is saved automatically in this browser with IndexedDB (falling back to `localStorage`,
about 5 MB, where IndexedDB is unavailable). Without cloud sync, saved projects belong to one browser
on one site address. Use **Export project** to back up or move a world.

Data from earlier versions is moved over on first load: each old project becomes a project with one
"Main map", and a map from the single-map version becomes the project "My first world".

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
