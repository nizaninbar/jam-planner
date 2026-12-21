import type { NoteColor, SongNote } from '../types/band';
import { supabase } from './supabaseClient';

/**
 * Only caller of the `song_notes` table (migrate_16): remarks on song sheets.
 * RLS returns the band's notes plus the caller's own personal notes, never another member's.
 */

interface NoteRow {
  id: string;
  song_id: string;
  member_id: string | null;
  kind: 'note' | 'highlight';
  start_pair: number;
  end_pair: number;
  target: 'lyrics' | 'chords' | null;
  start_pos: number | null;
  end_pos: number | null;
  text: string | null;
  color: NoteColor;
  anchor: string;
}

const COLUMNS = 'id, song_id, member_id, kind, start_pair, end_pair, target, start_pos, end_pos, text, color, anchor';

function fromRow(r: NoteRow): SongNote {
  return {
    id: r.id,
    songId: r.song_id,
    memberId: r.member_id ?? undefined,
    kind: r.kind,
    startPair: r.start_pair,
    endPair: r.end_pair,
    target: r.target ?? undefined,
    startPos: r.start_pos ?? undefined,
    endPos: r.end_pos ?? undefined,
    text: r.text ?? undefined,
    color: r.color,
    anchor: r.anchor,
  };
}

function toRow(bandId: string, n: SongNote) {
  return {
    id: n.id,
    band_id: bandId,
    song_id: n.songId,
    member_id: n.memberId ?? null,
    kind: n.kind,
    start_pair: n.startPair,
    end_pair: n.endPair,
    target: n.target ?? null,
    start_pos: n.startPos ?? null,
    end_pos: n.endPos ?? null,
    text: n.text ?? null,
    color: n.color,
    anchor: n.anchor,
  };
}

/** Every note the caller may see in the band, oldest first (so later notes draw on top). */
export async function getSongNotes(bandId: string): Promise<SongNote[]> {
  const { data, error } = await supabase
    .from('song_notes')
    .select(COLUMNS)
    .eq('band_id', bandId)
    .order('created_at', { ascending: true });
  if (error) {
    throw new Error(`Failed to load song notes: ${error.message}`);
  }
  return (data as NoteRow[]).map(fromRow);
}

export async function addSongNote(bandId: string, note: SongNote): Promise<void> {
  const { error } = await supabase.from('song_notes').insert(toRow(bandId, note));
  if (error) {
    throw new Error(`Failed to save note: ${error.message}`);
  }
}

/** Updates position, text and colour; scope (member_id) and kind never change after creation. */
export async function updateSongNote(note: SongNote): Promise<void> {
  const { data, error } = await supabase
    .from('song_notes')
    .update({
      start_pair: note.startPair,
      end_pair: note.endPair,
      target: note.target ?? null,
      start_pos: note.startPos ?? null,
      end_pos: note.endPos ?? null,
      text: note.text ?? null,
      color: note.color,
      anchor: note.anchor,
    })
    .eq('id', note.id)
    .select('id');
  if (error) {
    throw new Error(`Failed to save note: ${error.message}`);
  }
  // RLS hides rows you may not change, so a refused update is an empty result, not an error.
  if (data.length === 0) {
    throw new Error('Failed to save note: not allowed or already deleted');
  }
}

export async function deleteSongNote(noteId: string): Promise<void> {
  const { data, error } = await supabase.from('song_notes').delete().eq('id', noteId).select('id');
  if (error) {
    throw new Error(`Failed to delete note: ${error.message}`);
  }
  if (data.length === 0) {
    throw new Error('Failed to delete note: not allowed or already deleted');
  }
}
