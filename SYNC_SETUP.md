# Set up cloud sync (Supabase)

Cloud sync keeps your projects, maps and creature images the same on every device where you sign in.
It is **off** until you finish these steps. Without it, everything still works and is saved in the browser.

The setup takes about 15 minutes and uses the free Supabase plan. You only do it once, as the site owner.

## How it works, in short

- The app still saves to the browser first, so it works offline. When you are signed in, changes are
  copied to a table in your Supabase project a few seconds after you stop editing, and pulled on other
  devices every minute, when the tab comes back into view, and when the connection returns.
- If the same map was changed on two devices, **the most recent save wins** for that whole map.
  Edit one map on one device at a time.
- Sign-in uses your email: Supabase sends a 6- to 8-digit code (and a link). There are no passwords.
- **Only accounts you create can sign in.** The app never creates accounts, and you also switch off
  sign-ups in Supabase.
- Row Level Security in `supabase/schema.sql` lets each signed-in account read and write only its own
  rows. That is what makes it safe for the public key to be in `sync-config.js`.

## 1. Create a Supabase project

1. Sign up at <https://supabase.com> and choose **New project**.
2. Pick a name (for example `motd-ecosystem-map`), a strong database password (save it in a password
   manager; the app does not need it), and the region closest to you (for Indonesia: Singapore).
3. Wait until the project is ready.

## 2. Create the table

1. In the project, open **SQL Editor → New query**.
2. Paste the whole content of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   It should finish with "Success. No rows returned". Running it again is safe.

## 3. Allow only your own account

1. Open **Authentication → Users → Add user → Create new user**. Enter your email, any password
   (it is not used by the app) and tick **Auto Confirm User**. Repeat for anyone else who should be
   able to sync; each account sees only its own projects.
2. Open **Authentication → Sign In / Providers** (called **Providers** or **Settings** in some
   dashboard versions) and switch **off** "Allow new users to sign up". Keep the **Email** provider on.

If adding a user fails while sign-ups are off, switch sign-ups on, add the user, then switch them off again.

## 4. Tell Supabase the site address

Open **Authentication → URL Configuration**:

- **Site URL**: the address where the app is published, for example
  `https://ilham-han.github.io/MOTD-ecosystem-map/` (or `https://motd.co.id/` once the custom domain works).
- **Redirect URLs**: add the same address. Add every address you open the app from
  (for example both the `github.io` address and the custom domain).

The sign-in link in the email only works on addresses in this list. The code works everywhere.

## 5. Put the code in the sign-in email

Open **Authentication → Emails (Email Templates) → Magic Link** and add the code to the message, for example:

```html
<h2>Sign in to MOTD Ecosystem Map</h2>
<p>Your code: <strong>{{ .Token }}</strong></p>
<p>Or <a href="{{ .ConfirmationURL }}">sign in with this link</a> on the device where you asked for it.</p>
```

Use the **code** when you read the email on a different device (for example the email on your phone,
the app on your laptop). The **link** only works in the same browser that asked for it.

## 6. Connect the app

1. Open **Project Settings → API Keys** (or **Connect** at the top of the dashboard).
2. Copy the **Project URL** (`https://<something>.supabase.co`) and the **publishable** key
   (`sb_publishable_...`; older projects call it the `anon` `public` key).
3. Put both in [`sync-config.js`](sync-config.js):

   ```js
   window.MOTD_SYNC_CONFIG = {
     supabaseUrl: "https://<something>.supabase.co",
     supabaseKey: "sb_publishable_...",
   };
   ```

4. Commit and publish as usual (see `DEPLOY.md`).

**Never** put the `secret` or `service_role` key in this file or anywhere in the site. That key ignores
Row Level Security and would give anyone full access to the database.

## 7. Sign in

1. Open the published app and click the sync button in the top bar (it says **Sign in to sync**).
2. Enter your email and click **Send login email**.
3. Type the code from the email and click **Sign in**.

The first sign-in uploads the projects stored in that browser. On another device, sign in with the same
email: your projects appear there, and the starter example on that device is replaced by them.

**Sign out** only signs out that device: it first uploads any change that is still waiting, and the
projects stay saved in that browser. If a *different* account later signs in in the same browser, the
projects stored there are copied to that account too.

## Limits of the free plan

Check the current numbers on <https://supabase.com/pricing>; at the time of writing:

- **Paused after 1 week without activity.** Sync then shows an error. Open the Supabase dashboard and
  click **Restore project**; nothing in the app is lost, because every device keeps its own copy.
- **500 MB database.** Images are shrunk to at most 1024 px before they are saved (in a test, a 3 MB, 4000×3000
  photo-like JPEG became about 35 KB; a very detailed picture can reach a few hundred KB),
  so this is room for thousands of creature images.
- **Sign-in emails are limited** (a few per hour with Supabase's built-in email). Sign-in normally
  lasts until you sign out, so this rarely matters. For more, add your own SMTP server under
  **Authentication → Emails → SMTP Settings**.
- Supabase allows one code request per email every 60 seconds; a code expires after 1 hour.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Cloud sync is not set up for this site yet" | `sync-config.js` is empty or the new version is not published yet. |
| "Signups not allowed for otp" | The email has no account. Add it in step 3. |
| "Email rate limit exceeded" | Wait and try again later, or set up your own SMTP. |
| "Token has expired or is invalid" | Ask for a new code and use the newest email. |
| Sync error "relation ... motd_records does not exist" | Run `supabase/schema.sql` (step 2). |
| Sync error mentioning "row-level security" | Run `supabase/schema.sql` again; it restores the policies. |
| Sync stopped after a quiet week | Restore the paused project in the Supabase dashboard. |

## Remove sync

Empty both values in `sync-config.js` and publish. Every device keeps its projects in the browser.
To delete the cloud copy, delete the Supabase project (**Project Settings → General → Delete project**).
