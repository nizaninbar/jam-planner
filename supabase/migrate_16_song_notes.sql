-- Remarks on a song's play-along sheet: line notes, line ranges and word/chord highlights.
-- Safe to re-run. Run in the Supabase SQL Editor after migrate_15. No existing data is changed.
--
-- Two scopes in one table:
--   member_id = a member  -> a personal note, private to that member (any role, like song_keys);
--   member_id is null     -> a band note, written by admins, read by everyone in the band.
-- Notes point at the sheet by PAIR index (pair 0 = sheet rows 1-2, as parseChordSheet numbers them), never by raw
-- text row, and are never written into the sheet text. `anchor` is a snapshot of the start pair's text (lyrics,
-- else chords) so the app can re-attach a note when an admin inserts/deletes rows above it.
-- Chord highlights use chord TOKEN indexes (not columns) so they survive transposition.
-- color is a palette key (not hex) so each theme maps it to a readable colour.

create table if not exists song_notes (
  id text primary key,
  band_id text not null references bands(id) on delete cascade,
  song_id text not null references songs(id) on delete cascade,
  member_id text references members(id) on delete cascade,
  kind text not null check (kind in ('note', 'highlight')),
  start_pair integer not null check (start_pair >= 0),
  end_pair integer not null,
  target text check (target in ('lyrics', 'chords')),
  start_pos integer check (start_pos >= 0),
  end_pos integer,
  text text,
  color text not null default 'yellow' check (color in ('yellow', 'green', 'blue', 'pink', 'orange', 'red')),
  anchor text not null default '',
  created_at timestamptz not null default now(),
  check (end_pair >= start_pair),
  check (kind <> 'note' or (text is not null and length(btrim(text)) > 0 and length(text) <= 500)),
  check (kind <> 'highlight' or (target is not null and start_pos is not null and end_pos is not null
    and end_pair = start_pair and end_pos >= start_pos))
);

create index if not exists song_notes_song_idx on song_notes(band_id, song_id);

alter table song_notes enable row level security;

drop policy if exists "read song_notes" on song_notes;
drop policy if exists "insert song_notes" on song_notes;
drop policy if exists "update song_notes" on song_notes;
drop policy if exists "delete song_notes" on song_notes;

-- Band notes for every role in the band, plus your own personal notes. Nobody reads another member's personal notes.
create policy "read song_notes" on song_notes for select to authenticated
  using (
    (member_id is null and public.my_role(band_id) is not null)
    or member_id = public.my_member_id(band_id)
  );

-- Band notes: admins only. Personal notes: only as yourself. The song must belong to the same band.
create policy "insert song_notes" on song_notes for insert to authenticated
  with check (
    ((member_id is null and public.my_role(band_id) = 'admin') or member_id = public.my_member_id(band_id))
    and exists (select 1 from public.songs s where s.id = song_id and s.band_id = song_notes.band_id)
  );
create policy "update song_notes" on song_notes for update to authenticated
  using ((member_id is null and public.my_role(band_id) = 'admin') or member_id = public.my_member_id(band_id))
  with check (
    ((member_id is null and public.my_role(band_id) = 'admin') or member_id = public.my_member_id(band_id))
    and exists (select 1 from public.songs s where s.id = song_id and s.band_id = song_notes.band_id)
  );
create policy "delete song_notes" on song_notes for delete to authenticated
  using ((member_id is null and public.my_role(band_id) = 'admin') or member_id = public.my_member_id(band_id));
