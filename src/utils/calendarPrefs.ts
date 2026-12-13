export type CalendarMode = 'month' | 'upcoming';

const KEY = 'calendarMode';

// Fallback for when localStorage is blocked, so the choice survives remounts within the visit.
let memoryMode: CalendarMode = 'month';

/** Which view the calendar tab shows (month grid or upcoming list). Remembered per device. */
export function loadCalendarMode(): CalendarMode {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'upcoming' || value === 'month' ? value : memoryMode;
  } catch {
    return memoryMode;
  }
}

export function saveCalendarMode(mode: CalendarMode): void {
  memoryMode = mode;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}
