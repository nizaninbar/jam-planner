-- Per-member, per-song transposition ("my key", e.g. to play with a capo).
-- Safe to re-run. Run in the Supabase SQL Editor after migrate_13. No existing data is changed.
--
-- One row per (band, song, member); no row = 0 (original key). Each member reads and writes only their
-- own row, whatever their role (it is a personal preference, not band content), so viewers can use it too.

create table if not exists song_keys (
  band_id text not null references bands(id) on delete cascade,
  song_id text not null references songs(id) on delete cascade,
  member_id text not null references members(id) on delete cascade,
  shift integer not null check (shift between -5 and 6),
  primary key (song_id, member_id)
);

create index if not exists song_keys_member_idx on song_keys(band_id, member_id);

alter table song_keys enable row level security;

drop policy if exists "own read song_keys" on song_keys;
drop policy if exists "own insert song_keys" on song_keys;
drop policy if exists "own update song_keys" on song_keys;
drop policy if exists "own delete song_keys" on song_keys;

create policy "own read song_keys" on song_keys for select to authenticated
  using (member_id = public.my_member_id(band_id));
create policy "own insert song_keys" on song_keys for insert to authenticated
  with check (member_id = public.my_member_id(band_id));
create policy "own update song_keys" on song_keys for update to authenticated
  using (member_id = public.my_member_id(band_id)) with check (member_id = public.my_member_id(band_id));
create policy "own delete song_keys" on song_keys for delete to authenticated
  using (member_id = public.my_member_id(band_id));
