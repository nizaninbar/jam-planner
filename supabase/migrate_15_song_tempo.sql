-- Safe, additive migration - run this once in the Supabase SQL Editor (safe to re-run).
-- Adds a tempo to songs for the metronome: bpm (beats per minute) and beats_per_bar
-- (time signature numerator). Both optional; existing songs stay null. RLS is unchanged
-- (songs are already admin-write-only since migrate_08).

alter table songs add column if not exists bpm integer check (bpm between 20 and 300);
alter table songs add column if not exists beats_per_bar integer check (beats_per_bar between 1 and 12);

-- Rollback, if ever needed (safe - nothing old was touched):
--   alter table songs drop column bpm;
--   alter table songs drop column beats_per_bar;
