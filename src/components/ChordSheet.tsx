import { Fragment, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Icon } from './Icon';
import { useSheetFit } from '../hooks/useSheetFit';
import type { SongNote } from '../types/band';
import { parseChordSheet, transposePairs, type SheetPair } from '../utils/chordSheet';
import { isBlankPair } from '../utils/sheetFit';
import type { NotesVisibility } from '../utils/sheetPrefs';
import { rowMarks, segmentLine, tokenIndexAt, wordBoundsAt, type WordSelection } from '../utils/songNotes';

/** A tap on the sheet in marking mode. */
export type SheetTap =
  | { kind: 'word'; selection: WordSelection; noteId?: string }
  | { kind: 'note'; noteId: string }
  | { kind: 'line'; pair: number };

/** Remarks layer (migrate_16). Omitted for a sheet without remarks support. */
export interface SheetRemarks {
  /** Notes to draw: already re-anchored and filtered by visibility, oldest first. */
  notes: SongNote[];
  visibility: NotesVisibility;
  onVisibilityChange: (value: NotesVisibility) => void;
  /** Marking-mode toggle; omitted when the viewer can't write any notes. */
  onToggleMarking?: () => void;
  marking: boolean;
  selection: WordSelection | null;
  onTap: (tap: SheetTap) => void;
}

const VISIBILITY_LABELS: Record<NotesVisibility, string> = { all: 'הכול', mine: 'שלי', band: 'להקה', off: 'כבוי' };

export interface ChordSheetProps {
  sheet: string;
  dir: 'rtl' | 'ltr';
  /** Direction toggle button; omitted outside edit mode, where the direction is automatic. */
  onToggleDir?: () => void;
  shift: number;
  onShiftChange: (shift: number) => void;
  showChords: boolean;
  onToggleChords: () => void;
  /** Shown as a button in the toolbar; omitted while already full screen. */
  onFullscreen?: () => void;
  /** Fit to screen: columns + automatic font so the whole song shows at once. Held by SongDetail. */
  fitMode: boolean;
  onToggleFit: () => void;
  /** Hide the toolbar (full screen + fit mode, where SongDetail's "⋯" button shows it again). */
  toolbarHidden?: boolean;
  remarks?: SheetRemarks;
}

const SIZE_KEY = 'sheetFontScale';
const SIZE_MIN = 0.7;
const SIZE_MAX = 2.4;
const BASE_REM = 1.05;

// Fallback for when localStorage is blocked, so the size survives remounts (song change, full screen).
let memoryScale = 1;

function loadScale(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return n >= SIZE_MIN && n <= SIZE_MAX ? n : memoryScale;
  } catch {
    return memoryScale;
  }
}

/** Play-along view: every chord line sits directly above its lyric line. */
export function ChordSheet({
  sheet,
  dir,
  onToggleDir,
  shift,
  onShiftChange: setShift,
  showChords,
  onToggleChords,
  onFullscreen,
  fitMode,
  onToggleFit,
  toolbarHidden,
  remarks,
}: ChordSheetProps) {
  // Transposition is a per-viewer, non-persisted setting (held by SongDetail): the saved sheet is never changed.
  // Font size is remembered per device (tablet vs phone), unlike transposition.
  const [scale, setScale] = useState(loadScale);
  const resize = (next: number) => {
    const clamped = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(next * 10) / 10));
    setScale(clamped);
    memoryScale = clamped;
    try {
      localStorage.setItem(SIZE_KEY, String(clamped));
    } catch {
      // Storage may be unavailable; the size just won't persist.
    }
  };
  const allPairs = transposePairs(parseChordSheet(sheet), shift);
  // Lyrics only: drop chord-only lines (intros, solos) that would otherwise show as blank gaps.
  // Each row keeps its index in the full sheet: remarks point at that index.
  const shown = (p: SheetPair) => showChords || !!p.lyrics.trim() || !p.chords.trim();
  const rows = allPairs.map((pair, index) => ({ pair, index })).filter((r) => shown(r.pair));
  const pairs = rows.map((r) => r.pair);
  const step = (delta: number) => setShift((((shift + delta + 5) % 12) + 12) % 12 - 5);

  const notes = remarks?.notes ?? [];
  const marking = !!remarks?.marking;
  // Bubbles sit above their start line; one on a hidden (chord-only) line moves to the next shown line.
  const bubbles = new Map<number, SongNote[]>();
  let pending: SongNote[] = [];
  allPairs.forEach((pair, i) => {
    pending.push(...notes.filter((n) => n.kind === 'note' && n.startPair === i));
    if (shown(pair) && pending.length) {
      bubbles.set(i, pending);
      pending = [];
    }
  });
  if (pending.length && rows.length) {
    const last = rows[rows.length - 1].index;
    bubbles.set(last, [...(bubbles.get(last) ?? []), ...pending]);
  }
  const rangeAt = (i: number) =>
    notes.findLast((n) => n.kind === 'note' && n.endPair > n.startPair && n.startPair <= i && i <= n.endPair);

  const boxRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const fit = useSheetFit(fitMode, boxRef, colsRef, pairs, showChords, {
    lines: Array.from(bubbles.values()).reduce((sum, list) => sum + list.length, 0),
    key: notes.map((n) => `${n.id}:${n.startPair}-${n.endPair}:${n.text ?? ''}`).join('|'),
  });
  const baseFontPx = BASE_REM * 16;

  // One <pre> row. Plain text unless it has highlights, a selection, or marking mode (words become tap targets).
  const renderRow = (row: 'lyrics' | 'chords', text: string, pairIndex: number) => {
    const className = row === 'lyrics' ? 'lyric-line' : 'chord-line';
    const marks = remarks ? rowMarks(row, text, pairIndex, notes, remarks.selection) : [];
    if (!marks.length && !marking) {
      return <pre className={className}>{text || ' '}</pre>;
    }
    const segments = segmentLine(text, marks, marking);
    return (
      <pre className={className} data-row={row}>
        {segments.length === 0
          ? ' '
          : segments.map((seg) => {
              const inner: ReactNode = seg.mark ? (
                <mark className={`hl hl-${seg.mark.color}`} data-note={seg.mark.noteId}>
                  {seg.text}
                </mark>
              ) : (
                seg.text
              );
              return marking && seg.word ? (
                <span key={seg.start} className="tap-word" data-pos={seg.start}>
                  {inner}
                </span>
              ) : (
                <Fragment key={seg.start}>{inner}</Fragment>
              );
            })}
      </pre>
    );
  };

  const renderPair = ({ pair, index }: { pair: SheetPair; index: number }) => {
    const range = rangeAt(index);
    const notesHere = bubbles.get(index);
    const className = [
      'chord-pair',
      fitMode && isBlankPair(pair) ? 'blank' : '',
      range ? `in-range range-${range.color}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const bubbleList = notesHere?.map((n) => (
      <div key={n.id} className={`sheet-note note-${n.color}`} data-bubble-note={n.id}>
        <span className="sheet-note-scope" aria-label={n.memberId ? 'הערה אישית' : 'הערת להקה'}>
          {n.memberId ? '👤' : '🎵'}
        </span>
        <span dir="auto">{n.text}</span>
      </div>
    ));
    // Fit mode: a blank pair (section separator) is one empty line, a natural place for a column to start.
    if (fitMode && isBlankPair(pair)) {
      return (
        <div key={index} className={className} data-pair-index={index}>
          {bubbleList}
        </div>
      );
    }
    return (
      <div key={index} className={className} data-pair-index={index}>
        {bubbleList}
        {showChords && renderRow('chords', pair.chords, index)}
        {renderRow('lyrics', pair.lyrics, index)}
      </div>
    );
  };

  // Marking mode taps, by event delegation: a highlight or word, a bubble, else the line itself.
  const handleTap = (e: MouseEvent<HTMLDivElement>) => {
    if (!remarks || !marking) return;
    const el = e.target as HTMLElement;
    const pairEl = el.closest<HTMLElement>('[data-pair-index]');
    if (!pairEl) return;
    const pairIndex = Number(pairEl.dataset.pairIndex);
    const bubble = el.closest<HTMLElement>('[data-bubble-note]');
    if (bubble) {
      remarks.onTap({ kind: 'note', noteId: bubble.dataset.bubbleNote! });
      return;
    }
    const word = el.closest<HTMLElement>('[data-pos]');
    const rowEl = el.closest<HTMLElement>('[data-row]');
    if (word && rowEl) {
      const target = rowEl.dataset.row as 'lyrics' | 'chords';
      const pos = Number(word.dataset.pos);
      const pair = allPairs[pairIndex];
      const noteId = el.closest<HTMLElement>('[data-note]')?.dataset.note;
      if (target === 'lyrics') {
        const bounds = wordBoundsAt(pair.lyrics, pos);
        if (bounds) remarks.onTap({ kind: 'word', selection: { pair: pairIndex, target, ...bounds }, noteId });
      } else {
        const token = tokenIndexAt(pair.chords, pos);
        if (token >= 0) remarks.onTap({ kind: 'word', selection: { pair: pairIndex, target, start: token, end: token }, noteId });
      }
      return;
    }
    remarks.onTap({ kind: 'line', pair: pairIndex });
  };

  return (
    <div className={fitMode ? 'chord-sheet-wrap fit' : undefined}>
      {!toolbarHidden && (
      <div className="sheet-toolbar">
        <button type="button" className="sheet-reset" onClick={onToggleChords} aria-pressed={showChords}>
          {showChords ? 'אקורדים: מוצגים' : 'אקורדים: מוסתרים'}
        </button>
        {showChords && (
          <div className="sheet-tool-group" role="group" aria-label="טרנספוזיציה">
            <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="חצי טון למטה">
              −
            </button>
            <span className="sheet-shift" dir="ltr" aria-live="polite">
              {shift > 0 ? `+${shift / 2}` : shift / 2}
            </span>
            <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="חצי טון למעלה">
              +
            </button>
            {shift !== 0 && (
              <button type="button" className="sheet-reset" onClick={() => setShift(0)}>
                איפוס
              </button>
            )}
          </div>
        )}
        <button type="button" className="sheet-reset" onClick={onToggleFit} aria-pressed={fitMode}>
          {fitMode ? 'התאם למסך: פועל' : 'התאם למסך: כבוי'}
        </button>
        {fitMode ? (
          <span className="sheet-size" aria-live="polite">
            אוטו׳ <span dir="ltr">{fit ? Math.round((fit.fontPx / baseFontPx) * 100) : '…'}%</span>
          </span>
        ) : (
        <div className="sheet-tool-group" role="group" aria-label="גודל גופן">
          <button type="button" className="icon-btn" onClick={() => resize(scale - 0.1)} aria-label="הקטן גופן" disabled={scale <= SIZE_MIN}>
            A−
          </button>
          <span className="sheet-size" dir="ltr" aria-live="polite">
            {Math.round(scale * 100)}%
          </span>
          <button type="button" className="icon-btn" onClick={() => resize(scale + 0.1)} aria-label="הגדל גופן" disabled={scale >= SIZE_MAX}>
            A+
          </button>
        </div>
        )}
        {onFullscreen && (
          <button type="button" className="sheet-reset" onClick={onFullscreen}>
            <Icon name="fullscreen" size={16} /> מסך מלא
          </button>
        )}
        {onToggleDir && (
          <button type="button" className="sheet-reset" onClick={onToggleDir}>
            {dir === 'rtl' ? 'כיוון: ימין לשמאל' : 'כיוון: שמאל לימין'}
          </button>
        )}
        {remarks && (
          <label className="sheet-select">
            הערות:
            <select
              value={remarks.visibility}
              onChange={(e) => remarks.onVisibilityChange(e.target.value as NotesVisibility)}
              disabled={marking}
            >
              {(Object.keys(VISIBILITY_LABELS) as NotesVisibility[]).map((v) => (
                <option key={v} value={v}>
                  {VISIBILITY_LABELS[v]}
                </option>
              ))}
            </select>
          </label>
        )}
        {remarks?.onToggleMarking && (
          <button
            type="button"
            className={marking ? 'sheet-reset sheet-active' : 'sheet-reset'}
            onClick={remarks.onToggleMarking}
            aria-pressed={marking}
          >
            ✎ סימון
          </button>
        )}
      </div>
      )}
      {marking && (
        <p className="sheet-marking-hint" role="status">
          הקש על מילה או אקורד לסימון (הקשה נוספת באותה שורה מרחיבה), או על שטח ריק בשורה להוספת הערה.
        </p>
      )}
      {fitMode ? (
        <div
          ref={boxRef}
          className={['chord-sheet fit', fit?.overflow ? 'overflow' : '', marking ? 'marking' : ''].filter(Boolean).join(' ')}
          dir={dir}
          onClick={handleTap}
          style={
            {
              '--sheet-font-size': `${(fit?.fontPx ?? baseFontPx).toFixed(2)}px`,
              '--sheet-columns': fit?.columns ?? 1,
            } as CSSProperties
          }
        >
          {fit?.overflow && <p className="sheet-fit-hint">השיר ארוך מדי למסך אחד – גלול</p>}
          <div ref={colsRef} className="sheet-cols">
            {rows.map(renderPair)}
          </div>
        </div>
      ) : (
        <div
          className={marking ? 'chord-sheet marking' : 'chord-sheet'}
          dir={dir}
          style={{ '--sheet-font-size': `${(BASE_REM * scale).toFixed(3)}rem` } as CSSProperties}
          onClick={handleTap}
        >
          {rows.map(renderPair)}
        </div>
      )}
    </div>
  );
}
