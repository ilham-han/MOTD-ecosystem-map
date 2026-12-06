# MOTD Ecosystem Map

A browser app for building speculative evolution and alien horror ecosystem maps.

## Open the app

Double-click:

```text
Open MOTD Ecosystem Map.cmd
```

Or open `index.html` in your browser.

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

The interface is available in 12 languages. Pick one from the **Language** menu in the top bar:

English, Bahasa Indonesia, 简体中文 (Simplified Chinese), Español, Français, Deutsch,
Português (Brasil), Русский, العربية (Arabic, right-to-left layout), हिन्दी, 日本語, 한국어.

- On the first visit the app uses the browser's language, then English.
- The choice is remembered in the browser (`localStorage`).
- Link straight to a language with `?lang=`, for example `index.html?lang=id` or `index.html?lang=zh-CN`.
- Your organisms keep the names and notes you typed. "Load Ant World" loads the starter world in the current language.
- Saved maps and exported JSON store roles and relationships as English keys (`producer`, `eats`, ...), so a file made in one language opens in every other language.
- Native browser controls such as the file picker ("Choose File") follow the browser's own language, not this menu.

### Add or fix a translation

All text lives in `i18n.js`. English (`en`) is the reference.

1. Copy the `en` block, give it the new language code, and translate the values (keep `{organisms}` and `{links}` as they are).
2. Add the language to `LANGUAGES` at the top of the file with its native name and `dir` (`"rtl"` for right-to-left scripts).
3. A key missing in a language falls back to English, so a partial translation never breaks the page.

## Good next features

- Save multiple worlds.
- Add biome layers such as nest, canopy, cave, ocean, or alien ruins.
- Add creature cards with anatomy, behavior, weaknesses, and horror hooks.
- Export the map as an image for YouTube videos.
