export type AvailabilityStatus = 'available' | 'unavailable';

export type EventType = 'gig' | 'rehearsal-guided' | 'rehearsal-band-only';

export interface Member {
  id: string;
  name: string;
}

export interface Event {
  id: string;
  date: string;
  type: EventType;
  label: string;
  location?: string;
  /** Start time as "HH:MM" (wall-clock, no zone); absent = no time set. */
  time?: string;
  playlistId?: string;
  /** ISO timestamp of when to push a reminder; absent = no reminder. */
  remindAt?: string;
  /** True once the reminder has been pushed. */
  reminderSent?: boolean;
}

export interface Availability {
  memberId: string;
  date: string;
  status: AvailabilityStatus;
}

export interface Link {
  id: string;
  description: string;
  url: string;
}

export interface Song {
  id: string;
  name: string;
  lyrics?: string;
  chords?: string;
  structure?: string;
  /** Tempo for the metronome (20-300) and beats per bar (1-12). */
  bpm?: number;
  beatsPerBar?: number;
  /** Play-along text: lines alternate chords / lyrics (line 1 chords, line 2 lyrics, ...). */
  sheet?: string;
  links: Link[];
}

/** Palette key, not a colour: each theme maps it to a readable colour (`--note-<key>` in index.css). */
export type NoteColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange' | 'red';

/**
 * A remark on a song's sheet (table `song_notes`, migrate_16). Not part of `Band`: personal notes are private
 * per member, so they are loaded separately (songNoteService) instead of mixing scopes into getBand.
 * Positions are sheet PAIR indexes (pair 0 = rows 1-2), resolved against `anchor` by utils/songNotes.ts.
 */
export interface SongNote {
  id: string;
  songId: string;
  /** Undefined = a band note (admins write, everyone reads); otherwise the author's own private note. */
  memberId?: string;
  /** 'note': a text bubble on a line or a range of lines; 'highlight': coloured words on one line. */
  kind: 'note' | 'highlight';
  startPair: number;
  /** = startPair for one line; greater for a range (notes only). */
  endPair: number;
  /** Highlights: which row of the pair. */
  target?: 'lyrics' | 'chords';
  /** Highlights: lyrics = char offsets [start, end); chords = chord-token indexes [start, end]. */
  startPos?: number;
  endPos?: number;
  /** Note body (notes only). */
  text?: string;
  color: NoteColor;
  /** Text of the start pair when the note was made (lyrics, else chords), for re-attaching after sheet edits. */
  anchor: string;
}

export interface PlaylistEntry {
  songId: string;
  position: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  entries: PlaylistEntry[];
}

export type Role = 'admin' | 'member' | 'viewer';

/** What the signed-in user is allowed to be in the band; memberId is absent for e.g. a viewer. */
export interface Account {
  bandId: string;
  bandName: string;
  role: Role;
  memberId?: string;
}

export interface Band {
  id: string;
  name: string;
  members: Member[];
  events: Event[];
  availability: Availability[];
  songs: Song[];
  playlists: Playlist[];
  /** Band-wide links (shared drive, group chat, ...), shown in the header strip. */
  links: Link[];
}
