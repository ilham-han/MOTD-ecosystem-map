/*
 * Cloud sync settings (Supabase). See SYNC_SETUP.md.
 *
 * Leave both values empty to keep sync off: projects are then saved only in the browser.
 *
 * Use the PUBLISHABLE key (sb_publishable_...) or the legacy "anon" key. Both are meant to be
 * public and are safe in this file because Row Level Security in supabase/schema.sql only lets a
 * signed-in user read and write their own rows. Never put the secret / service_role key here.
 */
window.MOTD_SYNC_CONFIG = {
  supabaseUrl: "https://lxbuutghwzlzlctbbngv.supabase.co",
  supabaseKey: "sb_publishable_-kSRuJUG3amyRmVYXtU2oQ_4HEE44Vx",
};
