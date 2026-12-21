import { useEffect, useState } from 'react';
import { addSongNote, deleteSongNote, getSongNotes, updateSongNote } from '../data/songNoteService';
import type { SongNote } from '../types/band';

export interface SongNotesApi {
  /** Every note visible to me in the band (band notes + my own), oldest first. */
  notes: SongNote[];
  error: string | null;
  add: (note: SongNote) => void;
  update: (note: SongNote) => void;
  remove: (noteId: string) => void;
}

/**
 * Sheet remarks for the band, loaded once per band/member (like song_keys). Changes are optimistic and revert
 * with an inline error on failure; they don't go through `apply`/`getBand` since notes are not part of Band.
 */
export function useSongNotes(bandId: string, memberId: string | undefined): SongNotesApi {
  const [loaded, setLoaded] = useState<{ key: string; notes: SongNote[] }>({ key: '', notes: [] });
  const [error, setError] = useState<string | null>(null);
  const key = `${bandId}|${memberId ?? ''}`;

  useEffect(() => {
    let cancelled = false;
    getSongNotes(bandId)
      .then((notes) => {
        if (cancelled) return;
        // Keep notes added while this was loading.
        setLoaded((current) => ({
          key,
          notes: current.key === key ? [...notes, ...current.notes.filter((n) => !notes.some((m) => m.id === n.id))] : notes,
        }));
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [bandId, key]);

  const notes = loaded.key === key ? loaded.notes : [];
  const setNotes = (change: (notes: SongNote[]) => SongNote[]) =>
    setLoaded((current) => ({ key, notes: change(current.key === key ? current.notes : []) }));
  const fail = (revert: (notes: SongNote[]) => SongNote[]) => (err: Error) => {
    setNotes(revert);
    setError(err.message);
  };

  return {
    notes,
    error,
    add: (note) => {
      setError(null);
      setNotes((list) => [...list, note]);
      addSongNote(bandId, note).catch(fail((list) => list.filter((n) => n.id !== note.id)));
    },
    update: (note) => {
      const previous = notes.find((n) => n.id === note.id);
      if (!previous) return;
      setError(null);
      setNotes((list) => list.map((n) => (n.id === note.id ? note : n)));
      updateSongNote(note).catch(fail((list) => list.map((n) => (n.id === note.id ? previous : n))));
    },
    remove: (noteId) => {
      const index = notes.findIndex((n) => n.id === noteId);
      if (index < 0) return;
      const previous = notes[index];
      setError(null);
      setNotes((list) => list.filter((n) => n.id !== noteId));
      deleteSongNote(noteId).catch(
        fail((list) => (list.some((n) => n.id === noteId) ? list : [...list.slice(0, index), previous, ...list.slice(index)])),
      );
    },
  };
}
