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

- Add organisms, creatures, plants, parasites, decomposers, and apex threats.
- Connect them with relationships like eats, infects, hosts, protects, and competes with.
- Drag nodes around the map to arrange your ecosystem.
- Edit selected organisms in the right inspector.
- Load the starter World of Ant ecosystem.
- Export your ecosystem as JSON and import it again later.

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

## Good next features

- Save multiple worlds.
- Add biome layers such as nest, canopy, cave, ocean, or alien ruins.
- Add creature cards with anatomy, behavior, weaknesses, and horror hooks.
- Export the map as an image for YouTube videos.
