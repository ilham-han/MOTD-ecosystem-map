-- MOTD Ecosystem Map: cloud sync table for Supabase.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again; it only creates what is missing and replaces the policies and trigger.

create table if not exists public.motd_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  kind text not null check (kind in ('project', 'map', 'image')),
  project_id text,
  name text check (name is null or char_length(name) <= 200),
  data jsonb,
  deleted boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null,
  server_updated_at timestamptz not null default now(),
  primary key (user_id, id),
  -- One record (a map or a compressed image) may not exceed about 5 MB.
  constraint motd_records_data_size check (data is null or octet_length(data::text) <= 5000000)
);

-- Pulls ask for "my rows changed since <time>".
create index if not exists motd_records_user_changed on public.motd_records (user_id, server_updated_at);

-- Row Level Security: a signed-in user can only see and change their own rows.
-- Without this, the public (publishable) key in sync-config.js would expose every row.
alter table public.motd_records enable row level security;

drop policy if exists "Own rows: select" on public.motd_records;
drop policy if exists "Own rows: insert" on public.motd_records;
drop policy if exists "Own rows: update" on public.motd_records;
drop policy if exists "Own rows: delete" on public.motd_records;

create policy "Own rows: select" on public.motd_records
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Own rows: insert" on public.motd_records
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Own rows: update" on public.motd_records
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own rows: delete" on public.motd_records
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- The server stamps every write, so devices can ask for "everything changed since my last pull"
-- without trusting device clocks. An upload older than the stored row (by the app's own
-- updated_at) is ignored, so a device that was offline cannot overwrite newer work.
create or replace function public.motd_records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- keep the newer row that is already stored
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists motd_records_before_write on public.motd_records;
create trigger motd_records_before_write
  before insert or update on public.motd_records
  for each row execute function public.motd_records_before_write();

-- Only signed-in users may use the table; the anonymous role gets nothing.
revoke all on public.motd_records from anon;
grant select, insert, update, delete on public.motd_records to authenticated;
