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
