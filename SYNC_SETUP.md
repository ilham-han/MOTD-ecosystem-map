# Set up cloud sync (Supabase, free plan)

Cloud sync keeps your projects, maps and creature images the same on every device where you sign in.
It is **off** until you finish these steps. Without it, everything still works and is saved in the browser.

This setup is for personal use: one account (yours), the free Supabase plan, about 10 minutes, once.

## How it works, in short

- The app saves to the browser first, so it works offline. When you are signed in, changes are
  uploaded a few seconds after you stop editing, and other devices pick them up every minute,
  when the tab comes back into view, and when the connection returns.
- If the same map was changed on two devices, **the most recent save wins** for that whole map.
  Edit one map on one device at a time.
- You sign in with the email and password of the account you create in step 3. The app has no
  sign-up, and you switch sign-ups off in Supabase, so nobody else can get an account.
- Row Level Security in `supabase/schema.sql` lets an account read and write only its own rows.
  That is what makes it safe for the public key to be in `sync-config.js`.

## 1. Create a free Supabase project

1. Sign up at <https://supabase.com> and choose **New project** on the **Free** plan.
2. Pick a name (for example `motd-ecosystem-map`), a database password (the app does not use it;
   just keep it somewhere safe) and the region closest to you (for Indonesia: Singapore).
3. Wait until the project is ready.

## 2. Create the table

1. Open **SQL Editor → New query**.
2. Paste the whole content of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   It should finish with "Success. No rows returned". Running it again is safe.

## 3. Create your account and close sign-ups

1. Open **Authentication → Users → Add user → Create new user**. Enter your email and a **strong,
   unique password** (a password manager helps), and tick **Auto Confirm User**.
2. Open **Authentication → Sign In / Providers** (called **Providers** or **Settings** in some
   dashboard versions) and switch **off** "Allow new users to sign up". Keep the **Email** provider on.

If adding the user fails while sign-ups are off, switch sign-ups on, add the user, then switch them off again.

## 4. Connect the app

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

## 5. Sign in

1. Open the app and click the sync button in the top bar (it says **Sign in to sync**).
2. Enter the email and password from step 3 and click **Sign in**.

The first sign-in uploads the projects stored in that browser. On another device, sign in with the same
account: your projects appear there, and the starter example on that device is replaced by them.
You stay signed in on each device until you click **Sign out**.

**Sign out** only signs out that device: it first uploads any change that is still waiting, and the
projects stay saved in that browser.

## Free plan: what to know

Check the current numbers on <https://supabase.com/pricing>. At the time of writing:

- **The project is paused after about a week without activity.** Sync then shows an error. Open the
  Supabase dashboard and click **Restore project**; nothing is lost, because every device also keeps
  its own copy. Using the app with sync at least once a week avoids the pause.
- **500 MB database.** Images are shrunk to at most 1024 px before they are saved (in a test, a 3 MB,
  4000×3000 photo-like JPEG became about 35 KB; a very detailed picture can reach a few hundred KB),
  so this is room for thousands of creature images.
- **2 active free projects** per Supabase account.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| "Cloud sync is not set up for this site yet" | `sync-config.js` is empty or the new version is not published yet. |
| "Invalid login credentials" | Wrong email or password, or the user was not created in step 3. |
| "Email not confirmed" | Create the user again with **Auto Confirm User** ticked (step 3). |
| Sync error "relation ... motd_records does not exist" | Run `supabase/schema.sql` (step 2). |
| Sync error mentioning "row-level security" | Run `supabase/schema.sql` again; it restores the policies. |
| Sync stopped after a quiet week | Restore the paused project in the Supabase dashboard. |
| Signed out by itself | The sync dialog shows when and why. "Renewed in two places at once" means two tabs renewed the same sign-in; the app now allows one active tab. Other reasons: look at the Auth logs in the **Logs** section of the Supabase dashboard. On iPhone/iPad, Safari may also clear a site's stored data after 7 days without using it. Your projects stay on the device; sign in again. |

**Forgot the password?** Devices that are already signed in keep working. To set a new one, run this in
the SQL Editor with your own email and new password (do not delete the user instead: that also deletes
its synced projects):

```sql
update auth.users
set encrypted_password = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf'))
where email = 'you@example.com';
```

## Remove sync

Empty both values in `sync-config.js` and publish. Every device keeps its projects in the browser.
To delete the cloud copy, delete the Supabase project (**Project Settings → General → Delete project**).
