import type { NoteColor, SongNote } from '../types/band';
import type { SheetPair } from './chordSheet';
import type { NotesVisibility } from './sheetPrefs';

/** Remarks on a sheet (Part B of docs/plans/SONG_PAPER_MODE.md). Pure: no React, no Supabase. */

export const NOTE_COLORS: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'orange', 'red'];

export const NOTE_COLOR_LABELS: Record<NoteColor, string> = {
  yellow: 'צהוב',
  green: 'ירוק',
  blue: 'כחול',
  pink: 'ורוד',
  orange: 'כתום',
  red: 'אדום',
};

/** What a note remembers about its line: the lyrics, or the chords when the pair has no lyrics. */
export function pairAnchor(pair: SheetPair | undefined): string {
  if (!pair) return '';
  return pair.lyrics.trim() || pair.chords.trim();
}

/** Line length a highlight's positions are checked against: chars for lyrics, tokens for chords. */
function highlightLimit(pair: SheetPair, target: 'lyrics' | 'chords'): number {
  return target === 'lyrics' ? pair.lyrics.length : lineTokens(pair.chords).length;
}

/**
 * Places notes on the current sheet. A note stays at its pair if that pair's text still equals its anchor;
 * otherwise it moves (with its whole range) to the nearest pair whose text equals the anchor, which follows rows
 * inserted or deleted above it. No match = orphaned. Ranges running past the end are clamped.
 * Pass the UNtransposed pairs: chord anchors are stored in the original key.
 */
export function resolveNotes(pairs: SheetPair[], notes: SongNote[]): { placed: SongNote[]; orphaned: SongNote[] } {
  const placed: SongNote[] = [];
  const orphaned: SongNote[] = [];
  const anchors = pairs.map(pairAnchor);
  for (const note of notes) {
    let start = -1;
    if (note.startPair < pairs.length && anchors[note.startPair] === note.anchor) {
      start = note.startPair;
    } else if (note.anchor) {
      // An empty anchor (a blank line) would match any blank line, so only non-empty anchors move.
      for (let d = 1; d < pairs.length + note.startPair && start < 0; d++) {
        if (anchors[note.startPair + d] === note.anchor) start = note.startPair + d;
        else if (note.startPair - d >= 0 && anchors[note.startPair - d] === note.anchor) start = note.startPair - d;
      }
    }
    if (start < 0) {
      orphaned.push(note);
      continue;
    }
    const end = Math.min(pairs.length - 1, start + (note.endPair - note.startPair));
    if (note.kind === 'highlight') {
      const limit = highlightLimit(pairs[start], note.target ?? 'lyrics');
      if ((note.startPos ?? 0) >= limit) {
        orphaned.push(note);
        continue;
      }
    }
    placed.push(start === note.startPair && end === note.endPair ? note : { ...note, startPair: start, endPair: end });
  }
  return { placed, orphaned };
}

/** Which notes to draw, by the viewer's visibility choice. The server only ever returns band notes and mine. */
export function visibleNotes(notes: SongNote[], visibility: NotesVisibility): SongNote[] {
  switch (visibility) {
    case 'all':
      return notes;
    case 'mine':
      return notes.filter((n) => n.memberId);
    case 'band':
      return notes.filter((n) => !n.memberId);
    case 'off':
      return [];
  }
}

/** Your own personal notes; band notes only for admins (mirrors the RLS in migrate_16). */
export function canEditNote(note: SongNote, memberId: string | undefined, canEditBand: boolean): boolean {
  return note.memberId ? note.memberId === memberId : canEditBand;
}

export interface Mark {
  /** Char range [start, end) in the rendered line. */
  start: number;
  end: number;
  color: NoteColor | 'selected';
  noteId?: string;
}

export interface Segment {
  text: string;
  /** Char offset of the segment in the line. */
  start: number;
  mark?: Mark;
  /** False for a whitespace run (only meaningful with splitWords). */
  word: boolean;
}

/**
 * Splits a line into runs that share a mark. Overlapping marks: the later one in `marks` wins (pass oldest first).
 * splitWords also cuts at word/space boundaries, so each word can be its own tap target in marking mode.
 */
export function segmentLine(text: string, marks: Mark[], splitWords = false): Segment[] {
  const owner: (Mark | undefined)[] = new Array(text.length);
  for (const m of marks) {
    for (let i = Math.max(0, m.start); i < Math.min(text.length, m.end); i++) owner[i] = m;
  }
  const segments: Segment[] = [];
  let i = 0;
  while (i < text.length) {
    const mark = owner[i];
    const space = /\s/.test(text[i]);
    let j = i + 1;
    while (j < text.length && owner[j] === mark && (!splitWords || /\s/.test(text[j]) === space)) j++;
    segments.push({ text: text.slice(i, j), start: i, mark, word: !space });
    i = j;
  }
  return segments;
}

/** The non-space runs of a line (chord tokens, or words), as char ranges [start, end). */
export function lineTokens(line: string): { start: number; end: number }[] {
  return Array.from(line.matchAll(/\S+/g), (m) => ({ start: m.index, end: m.index + m[0].length }));
}

/** Char range of chord tokens [startTok, endTok] in a (transposed) chord line; null if out of range. */
export function tokenRangeToChars(line: string, startTok: number, endTok: number): { start: number; end: number } | null {
  const tokens = lineTokens(line);
  if (startTok >= tokens.length) return null;
  return { start: tokens[startTok].start, end: tokens[Math.min(endTok, tokens.length - 1)].end };
}

/** Index of the token covering char `pos`, or -1 on whitespace. */
export function tokenIndexAt(line: string, pos: number): number {
  return lineTokens(line).findIndex((t) => pos >= t.start && pos < t.end);
}

/** The whole word around char `index` as [start, end), or null on whitespace. */
export function wordBoundsAt(text: string, index: number): { start: number; end: number } | null {
  if (index < 0 || index >= text.length || /\s/.test(text[index])) return null;
  let start = index;
  let end = index + 1;
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  while (end < text.length && !/\s/.test(text[end])) end++;
  return { start, end };
}

/** Marks for one row of a pair: highlights on that row (positions converted to chars) plus the tap selection. */
export function rowMarks(
  row: 'lyrics' | 'chords',
  text: string,
  pairIndex: number,
  notes: SongNote[],
  selection: WordSelection | null,
): Mark[] {
  const marks: Mark[] = [];
  for (const n of notes) {
    if (n.kind !== 'highlight' || n.startPair !== pairIndex || (n.target ?? 'lyrics') !== row) continue;
    const range =
      row === 'lyrics'
        ? { start: n.startPos ?? 0, end: n.endPos ?? 0 }
        : tokenRangeToChars(text, n.startPos ?? 0, n.endPos ?? 0);
    if (range) marks.push({ ...range, color: n.color, noteId: n.id });
  }
  if (selection && selection.pair === pairIndex && selection.target === row) {
    const range =
      row === 'lyrics' ? { start: selection.start, end: selection.end } : tokenRangeToChars(text, selection.start, selection.end);
    if (range) marks.push({ ...range, color: 'selected' });
  }
  return marks;
}

/** Words picked by tapping in marking mode, always on one row of one pair. Same position units as a highlight. */
export interface WordSelection {
  pair: number;
  target: 'lyrics' | 'chords';
  start: number;
  end: number;
}

/**
 * A tap on a word: starts a selection, or extends the current one when it is on the same row
 * (from the earliest to the latest tapped word). Tapping the only selected word again clears it.
 */
export function extendSelection(current: WordSelection | null, tapped: WordSelection): WordSelection | null {
  if (!current || current.pair !== tapped.pair || current.target !== tapped.target) return tapped;
  if (current.start === tapped.start && current.end === tapped.end) return null;
  return { ...current, start: Math.min(current.start, tapped.start), end: Math.max(current.end, tapped.end) };
}
