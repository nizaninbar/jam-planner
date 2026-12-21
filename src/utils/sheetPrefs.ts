const SHOW_CHORDS_KEY = 'sheetShowChords';

// Fallback for when localStorage is blocked, so the choice survives remounts within the visit.
let memoryShowChords = true;

/** Whether the play-along sheet shows chord lines. Remembered per device; defaults to on. */
export function loadShowChords(): boolean {
  try {
    const value = localStorage.getItem(SHOW_CHORDS_KEY);
    return value === null ? memoryShowChords : value === '1';
  } catch {
    return memoryShowChords;
  }
}

export function saveShowChords(show: boolean): void {
  memoryShowChords = show;
  try {
    localStorage.setItem(SHOW_CHORDS_KEY, show ? '1' : '0');
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}

const FIT_MODE_KEY = 'sheetFitMode';
let memoryFitMode = false;

/** Whether the sheet is fitted to the screen (columns + automatic font). Per device; defaults to off. */
export function loadFitMode(): boolean {
  try {
    const value = localStorage.getItem(FIT_MODE_KEY);
    return value === null ? memoryFitMode : value === '1';
  } catch {
    return memoryFitMode;
  }
}

export function saveFitMode(on: boolean): void {
  memoryFitMode = on;
  try {
    localStorage.setItem(FIT_MODE_KEY, on ? '1' : '0');
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}

/** Which sheet remarks to show: everything, only my personal ones, only band ones, or none. */
export type NotesVisibility = 'all' | 'mine' | 'band' | 'off';
const NOTES_VISIBILITY_KEY = 'sheetNotesVisibility';
const VISIBILITIES: NotesVisibility[] = ['all', 'mine', 'band', 'off'];
let memoryNotesVisibility: NotesVisibility = 'all';

/** Per device; defaults to all. */
export function loadNotesVisibility(): NotesVisibility {
  try {
    const value = localStorage.getItem(NOTES_VISIBILITY_KEY) as NotesVisibility | null;
    return value && VISIBILITIES.includes(value) ? value : memoryNotesVisibility;
  } catch {
    return memoryNotesVisibility;
  }
}

export function saveNotesVisibility(value: NotesVisibility): void {
  memoryNotesVisibility = value;
  try {
    localStorage.setItem(NOTES_VISIBILITY_KEY, value);
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}
