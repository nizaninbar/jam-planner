import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { NoteColor, SongNote } from '../types/band';
import { NOTE_COLORS, NOTE_COLOR_LABELS } from '../utils/songNotes';

export type NoteScope = 'personal' | 'band';

export interface NoteDraft {
  text: string;
  color: NoteColor;
  endPair: number;
  scope: NoteScope;
}

interface SheetNoteEditorProps {
  /** The note or highlight being edited; undefined = a new line note at `startPair`. */
  note?: SongNote;
  startPair: number;
  /** Last pair index of the sheet (a range can't run past it). */
  maxPair: number;
  /** Text shown for a pair (lyrics, else chords), to quote the line(s) the note is on. */
  lineText: (pair: number) => string;
  /** Admins who are also members choose personal/band for a new note; otherwise the scope is fixed. */
  scopes: NoteScope[];
  defaultColor: NoteColor;
  onSave: (draft: NoteDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
}

/** Bottom-sheet dialog for a line note / range (text, colour, "up to line", scope) or a highlight's colour. */
export function SheetNoteEditor({
  note,
  startPair,
  maxPair,
  lineText,
  scopes,
  defaultColor,
  onSave,
  onDelete,
  onClose,
}: SheetNoteEditorProps) {
  const isHighlight = note?.kind === 'highlight';
  const [text, setText] = useState(note?.text ?? '');
  const [color, setColor] = useState<NoteColor>(note?.color ?? defaultColor);
  const [endPair, setEndPair] = useState(note ? note.endPair : startPair);
  const [scope, setScope] = useState<NoteScope>(note ? (note.memberId ? 'personal' : 'band') : scopes[0]);
  const [textError, setTextError] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Same focus/scroll handling as DayEditorModal: focus in, give focus back on close, lock the page behind.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>('textarea, button:not(.modal-close)')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isHighlight && !text.trim()) {
      setTextError(true);
      return;
    }
    onSave({ text: text.trim(), color, endPair, scope });
  };

  const lines = endPair - startPair + 1;
  const title = isHighlight ? 'עריכת סימון' : note ? 'עריכת הערה' : 'הערה חדשה';

  return (
    <div className="modal-backdrop sheet-note-modal" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="סגור">
            ✕
          </button>
        </div>
        <form className="form-stack" onSubmit={submit} noValidate>
          <p className="sheet-note-quote" dir="auto">
            {lineText(startPair) || '(שורה ריקה)'}
          </p>
          {!isHighlight && (
            <label>
              הערה
              <textarea
                rows={3}
                maxLength={500}
                value={text}
                dir="auto"
                onChange={(e) => {
                  setText(e.target.value);
                  setTextError(false);
                }}
                aria-invalid={textError}
              />
              {textError && (
                <span className="error-text" role="alert">
                  כתוב משהו בהערה
                </span>
              )}
            </label>
          )}
          <div className="note-swatches" role="radiogroup" aria-label="צבע">
            {NOTE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={NOTE_COLOR_LABELS[c]}
                className={`note-swatch swatch-${c}`}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
          {!isHighlight && (
            <div className="note-range">
              <span>עד שורה:</span>
              <div className="sheet-tool-group">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setEndPair(endPair - 1)}
                  disabled={endPair <= startPair}
                  aria-label="שורה אחת פחות"
                >
                  −
                </button>
                <span className="sheet-shift" aria-live="polite">
                  {lines === 1 ? 'שורה זו' : `${lines} שורות`}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setEndPair(endPair + 1)}
                  disabled={endPair >= maxPair}
                  aria-label="שורה אחת יותר"
                >
                  +
                </button>
              </div>
              {lines > 1 && (
                <p className="sheet-note-quote" dir="auto">
                  … {lineText(endPair) || '(שורה ריקה)'}
                </p>
              )}
            </div>
          )}
          {!note && scopes.length > 1 && (
            <div className="note-scope" role="radiogroup" aria-label="למי">
              {scopes.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={scope === s}
                  className={scope === s ? 'sheet-reset sheet-active' : 'sheet-reset'}
                  onClick={() => setScope(s)}
                >
                  {s === 'personal' ? '👤 אישית (רק אני)' : '🎵 להקה (כולם רואים)'}
                </button>
              ))}
            </div>
          )}
          <div className="event-form-actions">
            <button type="submit" className="btn btn-primary">
              שמור
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              ביטול
            </button>
          </div>
          {onDelete && (
            <button type="button" className="text-btn danger" onClick={onDelete}>
              {isHighlight ? 'מחק סימון' : 'מחק הערה'}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
