import { supabase } from './supabaseClient';

/** Only caller of the `song_keys` table: a member's own transposition (semitones) per song. */

export async function getMySongShifts(bandId: string, memberId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from('song_keys')
    .select('song_id, shift')
    .match({ band_id: bandId, member_id: memberId });
  if (error) {
    throw new Error(`Failed to load song keys: ${error.message}`);
  }
  return Object.fromEntries((data as { song_id: string; shift: number }[]).map((r) => [r.song_id, r.shift]));
}

/** shift 0 = original key, stored as no row. */
export async function setMySongShift(bandId: string, memberId: string, songId: string, shift: number): Promise<void> {
  const { error } =
    shift === 0
      ? await supabase.from('song_keys').delete().match({ song_id: songId, member_id: memberId })
      : await supabase
          .from('song_keys')
          .upsert({ band_id: bandId, song_id: songId, member_id: memberId, shift }, { onConflict: 'song_id,member_id' });
  if (error) {
    throw new Error(`Failed to save song key: ${error.message}`);
  }
}
