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
