import { useState } from 'react';
import type { Band } from '../types/band';
import { loadCalendarMode, saveCalendarMode, type CalendarMode } from '../utils/calendarPrefs';
import { Calendar } from './Calendar';
import { UpcomingView } from './UpcomingView';

interface CalendarTabProps {
  band: Band;
  onDayClick: (date: Date) => void;
  onOpenDay: (date: string) => void;
}

const MODES: { mode: CalendarMode; label: string }[] = [
  { mode: 'month', label: 'לוח שנה' },
  { mode: 'upcoming', label: 'קרובים' },
];

// One tab for time: the month grid or the upcoming-events list, switched by a segmented control.
export function CalendarTab({ band, onDayClick, onOpenDay }: CalendarTabProps) {
  const [mode, setMode] = useState<CalendarMode>(loadCalendarMode);

  const choose = (next: CalendarMode) => {
    setMode(next);
    saveCalendarMode(next);
  };

  return (
    <>
      <div className="segmented" role="group" aria-label="תצוגה">
        {MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            className={m.mode === mode ? 'segmented-btn active' : 'segmented-btn'}
            aria-pressed={m.mode === mode}
            onClick={() => choose(m.mode)}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode === 'month' ? <Calendar band={band} onDayClick={onDayClick} /> : <UpcomingView band={band} onOpenDay={onOpenDay} />}
    </>
  );
}
