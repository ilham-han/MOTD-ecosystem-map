# Deploy MOTD Ecosystem Map

The app is a static site: `index.html`, `styles.css`, `app.js`, `i18n.js`, `templates.js`, `storage.js`,
`images.js`, `tabs.js`, `sync.js`, `sync-config.js`, the `vendor/` folder and `site.webmanifest`.
(`supabase/` holds the database setup for cloud sync and is not needed by the site itself.)
There is no build step and no server code, so any static host works. Upload the files as they are,
with `index.html` at the root.

Pick one of the three options below. GitHub Pages is the simplest because the code already lives on GitHub.

> **Before you switch hosts or domains:** projects are saved in the visitor's browser (IndexedDB),
> and browsers keep that storage separate for every domain. A map made on
> `ilham-han.github.io` will not appear on `motd.co.id` or on a Netlify/Vercel address.
> Use **Export project** on the old address and **Import project** on the new one to move each project,
> or switch on cloud sync (`SYNC_SETUP.md`): synced projects appear on every address where you sign in.
> With sync, add every address to Supabase's redirect URLs (step 4 of `SYNC_SETUP.md`).

## Option 1: GitHub Pages (recommended)

GitHub Pages is already switched on for this repository. To check or change it:

1. Open the repository on GitHub, then **Settings → Pages** (under "Code and automation").
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/ (root)`**, then **Save**.
4. Wait a minute or two. The page shows the live address, normally
   `https://ilham-han.github.io/MOTD-ecosystem-map/`.

Every push or merge to `main` publishes a new version automatically.

### Custom domain (for example `motd.co.id`)

1. At your domain registrar, add DNS records:
   - For the bare domain (`motd.co.id`): four **A** records pointing to
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`.
   - For `www.motd.co.id`: a **CNAME** record pointing to `ilham-han.github.io`
     (the user domain only, without `/MOTD-ecosystem-map`).
   - Remove any older A or CNAME records for the same names; they conflict.
2. In **Settings → Pages → Custom domain**, enter the domain and **Save**. GitHub commits a
   `CNAME` file for you. Do not create or edit that file by hand: a typo in it (for example
   `motd.co.ic` instead of `motd.co.id`) breaks the domain.
3. When the DNS check passes, tick **Enforce HTTPS**. DNS changes can take up to 24 hours.
4. To check the records, run `dig motd.co.id +noall +answer` and confirm the four addresses above.

GitHub's current addresses and steps are in
[Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

## Option 2: Netlify Drop (no Git needed)

1. Go to <https://app.netlify.com/drop>.
2. Drag the project folder (the one that contains `index.html`) onto the page.
3. Netlify gives you an address ending in `.netlify.app`.
4. Sign up or log in to **claim** the site. Sites that are not claimed are deleted after about an hour.
5. To update, open the site in the Netlify dashboard and drop the new folder into the
   **Production deploys** area.

Do not drop the `.git` folder. Copy only the site files if your folder contains it.

Docs: [Get started with Netlify Drop](https://docs.netlify.com/start/get-started-with-drop/).

## Option 3: Vercel

1. Log in at <https://vercel.com> with your GitHub account.
2. Choose **Add New → Project** and **Import** the `MOTD-ecosystem-map` repository.
3. Set **Framework Preset** to **Other**. Leave the build command and output directory empty.
4. Click **Deploy**. Vercel gives you an address ending in `.vercel.app` and redeploys on every push to `main`.

Docs: [Import an existing project](https://vercel.com/docs/getting-started-with-vercel/import).

## After deploying

- Open the live address and check that the **Language** menu switches between English and Bahasa Indonesia.
- If cloud sync is set up, click the sync button, sign in and check that it shows **Synced**.
- Share a direct link to a language with `?lang=`, for example
  `https://ilham-han.github.io/MOTD-ecosystem-map/?lang=id`.
