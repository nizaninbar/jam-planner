import { useRef, useState } from 'react';
import { bpmFromTaps, clampBpm, useMetronome } from '../utils/metronome';

interface Props {
  bpm: number;
  beats: number;
  /** When given, shows −/+ and tap-tempo (free use, e.g. the tools tab). Omit for read-only. */
  onBpmChange?: (bpm: number) => void;
  /** When given (with onBpmChange), shows a beats-per-bar −/+. */
  onBeatsChange?: (beats: number) => void;
}

export function Metronome({ bpm, beats, onBpmChange, onBeatsChange }: Props) {
  const [muted, setMuted] = useState(false);
  const { running, currentBeat, start, stop } = useMetronome(bpm, beats, muted);
  const taps = useRef<number[]>([]);

  const tap = () => {
    const now = Date.now();
    const last = taps.current[taps.current.length - 1];
    taps.current = last !== undefined && now - last > 2000 ? [now] : [...taps.current, now];
    const next = bpmFromTaps(taps.current);
    if (next && onBpmChange) onBpmChange(next);
  };

  return (
    <div className="metronome" dir="ltr">
      <div className="metronome-dots" aria-hidden="true">
        {Array.from({ length: beats }, (_, i) => (
          <span
            key={i}
            className={`metronome-dot${i === 0 ? ' accent' : ''}${running && i === currentBeat ? ' active' : ''}`}
          />
        ))}
      </div>
      {onBeatsChange && (
        <div className="sheet-tool-group metronome-beats">
          <button type="button" className="sheet-reset" onClick={() => onBeatsChange(beats - 1)} aria-label="פחות פעמים בתיבה">
            −
          </button>
          <span className="sheet-shift">{beats} פעמים בתיבה</span>
          <button type="button" className="sheet-reset" onClick={() => onBeatsChange(beats + 1)} aria-label="יותר פעמים בתיבה">
            +
          </button>
        </div>
      )}
      <div className="sheet-toolbar">
        <div className="sheet-tool-group">
          {onBpmChange && (
            <button type="button" className="sheet-reset" onClick={() => onBpmChange(clampBpm(bpm - 1))} aria-label="הורד קצב">
              −
            </button>
          )}
          <span className="sheet-shift">
            {bpm} BPM · {beats} פעמים
          </span>
          {onBpmChange && (
            <button type="button" className="sheet-reset" onClick={() => onBpmChange(clampBpm(bpm + 1))} aria-label="הגבר קצב">
              +
            </button>
          )}
        </div>
        <div className="sheet-tool-group">
          {onBpmChange && (
            <button type="button" className="sheet-reset" onClick={tap}>
              Tap
            </button>
          )}
          <button
            type="button"
            className="sheet-reset"
            aria-pressed={muted}
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'הפעל צליל' : 'השתק'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button type="button" className="btn btn-primary" onClick={running ? stop : start}>
            {running ? '■ עצור' : '▶ נגן'}
          </button>
        </div>
      </div>
    </div>
  );
}
