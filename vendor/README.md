# Vendored libraries

| File | Library | Version | License | Source |
| --- | --- | --- | --- | --- |
| `supabase.js` | [@supabase/supabase-js](https://github.com/supabase/supabase-js) (UMD build, `dist/umd/supabase.js`) | 2.120.0 | MIT, see `supabase-js.LICENSE` | npm package `@supabase/supabase-js@2.120.0` |

The file is copied unchanged so the site needs no build step and no third-party CDN.
It is only downloaded when cloud sync is configured in `sync-config.js`.

To update: `npm pack @supabase/supabase-js@<version>`, unpack it, and copy
`package/dist/umd/supabase.js` and `package/LICENSE` here.
