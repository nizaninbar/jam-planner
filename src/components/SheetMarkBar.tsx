import type { NoteColor } from '../types/band';
import { NOTE_COLORS, NOTE_COLOR_LABELS } from '../utils/songNotes';
import type { NoteScope } from './SheetNoteEditor';

interface SheetMarkBarProps {
  color: NoteColor;
  onColor: (color: NoteColor) => void;
  /** Shown only when the viewer can write both kinds (an admin who is also a member). */
  scopes: NoteScope[];
  scope: NoteScope;
  onScope: (scope: NoteScope) => void;
  onHighlight: () => void;
  onAddNote: () => void;
  onCancel: () => void;
}

/** Floating bar while words are selected in marking mode: colour, then highlight them or add a note on the line. */
export function SheetMarkBar({ color, onColor, scopes, scope, onScope, onHighlight, onAddNote, onCancel }: SheetMarkBarProps) {
  return (
    <div className="sheet-mark-bar" role="toolbar" aria-label="סימון">
      <div className="note-swatches" role="radiogroup" aria-label="צבע">
        {NOTE_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={NOTE_COLOR_LABELS[c]}
            className={`note-swatch swatch-${c}`}
            onClick={() => onColor(c)}
          />
        ))}
      </div>
      <div className="sheet-mark-actions">
        {scopes.length > 1 && (
          <button
            type="button"
            className="sheet-reset"
            onClick={() => onScope(scope === 'personal' ? 'band' : 'personal')}
            aria-label={scope === 'personal' ? 'סימון אישי, החלף ללהקה' : 'סימון להקה, החלף לאישי'}
          >
            {scope === 'personal' ? '👤 אישי' : '🎵 להקה'}
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onHighlight}>
          סמן
        </button>
        <button type="button" className="btn btn-secondary" onClick={onAddNote}>
          הוסף הערה
        </button>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label="בטל בחירה">
          ✕
        </button>
      </div>
    </div>
  );
}
