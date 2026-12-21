import { useMemo, useState } from 'react';
import type { SongNotesApi } from '../hooks/useSongNotes';
import type { NoteColor, SongNote } from '../types/band';
import { parseChordSheet } from '../utils/chordSheet';
import { newId } from '../utils/id';
import type { NotesVisibility } from '../utils/sheetPrefs';
import {
  canEditNote,
  extendSelection,
  pairAnchor,
  resolveNotes,
  visibleNotes,
  type WordSelection,
} from '../utils/songNotes';
import { ChordSheet, type ChordSheetProps, type SheetTap } from './ChordSheet';
import { SheetMarkBar } from './SheetMarkBar';
import { SheetNoteEditor, type NoteDraft, type NoteScope } from './SheetNoteEditor';

interface SongSheetProps extends Omit<ChordSheetProps, 'remarks'> {
  songId: string;
  notesApi: SongNotesApi;
  /** The signed-in member: author of personal notes. Without one, only band notes (admins) can be written. */
  memberId?: string;
  canEditBand: boolean;
  visibility: NotesVisibility;
  onVisibilityChange: (value: NotesVisibility) => void;
  /** Marking mode lives in SongDetail so going in and out of full screen keeps it. */
  marking: boolean;
  onMarkingChange: (on: boolean) => void;
}

/**
 * The play-along sheet with its remarks: re-anchors the song's notes, handles marking-mode taps
 * (word selection -> mark bar, line -> note editor, existing note -> edit), and lists orphaned notes.
 */
export function SongSheet({
  songId,
  notesApi,
  memberId,
  canEditBand,
  visibility,
  onVisibilityChange,
  marking,
  onMarkingChange,
  ...sheetProps
}: SongSheetProps) {
  const rawPairs = useMemo(() => parseChordSheet(sheetProps.sheet), [sheetProps.sheet]);
  const songNotes = notesApi.notes.filter((n) => n.songId === songId);
  const { placed, orphaned } = resolveNotes(rawPairs, songNotes);
  // Marking shows everything, so you never mark on top of a note you can't see.
  const shownNotes = visibleNotes(placed, marking ? 'all' : visibility);

  const scopes: NoteScope[] = [...(memberId ? (['personal'] as const) : []), ...(canEditBand ? (['band'] as const) : [])];
  const canWrite = scopes.length > 0;
  const [scope, setScope] = useState<NoteScope>(scopes[0] ?? 'personal');
  const [color, setColor] = useState<NoteColor>('yellow');
  const [selection, setSelection] = useState<WordSelection | null>(null);
  const [editor, setEditor] = useState<{ noteId?: string; startPair: number } | null>(null);
  // An orphaned note waiting for the line (or word, for a highlight) to re-attach it to.
  const [attaching, setAttaching] = useState<SongNote | null>(null);
  const activeSelection = marking ? selection : null;

  const editable = (note: SongNote) => canEditNote(note, memberId, canEditBand);
  const findPlaced = (id: string) => placed.find((n) => n.id === id);
  const memberFor = (s: NoteScope) => (s === 'personal' ? memberId : undefined);

  const attach = (tap: SheetTap) => {
    if (!attaching) return;
    if (attaching.kind === 'highlight') {
      if (tap.kind !== 'word') return; // a highlight needs words
      const { pair, target, start, end } = tap.selection;
      notesApi.update({ ...attaching, startPair: pair, endPair: pair, target, startPos: start, endPos: end, anchor: pairAnchor(rawPairs[pair]) });
    } else {
      const pair = tap.kind === 'word' ? tap.selection.pair : tap.kind === 'line' ? tap.pair : -1;
      if (pair < 0) return;
      const endPair = Math.min(rawPairs.length - 1, pair + (attaching.endPair - attaching.startPair));
      notesApi.update({ ...attaching, startPair: pair, endPair, anchor: pairAnchor(rawPairs[pair]) });
    }
    setAttaching(null);
    setSelection(null);
  };

  const handleTap = (tap: SheetTap) => {
    if (attaching) {
      attach(tap);
      return;
    }
    if (tap.kind === 'note') {
      const note = findPlaced(tap.noteId);
      if (note && editable(note)) {
        setSelection(null);
        setEditor({ noteId: note.id, startPair: note.startPair });
      }
    } else if (tap.kind === 'line') {
      setSelection(null);
      setEditor({ startPair: tap.pair });
    } else {
      const note = tap.noteId ? findPlaced(tap.noteId) : undefined;
      const extending = selection && selection.pair === tap.selection.pair && selection.target === tap.selection.target;
      if (note && editable(note) && !extending) {
        setSelection(null);
        setEditor({ noteId: note.id, startPair: note.startPair });
      } else {
        setSelection(extendSelection(selection, tap.selection));
      }
    }
  };

  const addHighlight = () => {
    if (!activeSelection) return;
    const { pair, target, start, end } = activeSelection;
    notesApi.add({
      id: newId(),
      songId,
      memberId: memberFor(scope),
      kind: 'highlight',
      startPair: pair,
      endPair: pair,
      target,
      startPos: start,
      endPos: end,
      color,
      anchor: pairAnchor(rawPairs[pair]),
    });
    setSelection(null);
  };

  const editing = editor?.noteId ? findPlaced(editor.noteId) : undefined;
  const saveDraft = (draft: NoteDraft) => {
    if (!editor) return;
    if (editing) {
      notesApi.update({ ...editing, text: editing.kind === 'note' ? draft.text : undefined, color: draft.color, endPair: editing.kind === 'note' ? draft.endPair : editing.endPair });
    } else {
      notesApi.add({
        id: newId(),
        songId,
        memberId: memberFor(draft.scope),
        kind: 'note',
        startPair: editor.startPair,
        endPair: draft.endPair,
        text: draft.text,
        color: draft.color,
        anchor: pairAnchor(rawPairs[editor.startPair]),
      });
    }
    setColor(draft.color);
    setEditor(null);
  };

  // Personal orphans are always the viewer's own; band orphans only matter to admins, who can fix them.
  const myOrphans = orphaned.filter((n) => editable(n));

  return (
    <>
      {notesApi.error && (
        <p className="muted" role="alert">
          תקלה בהערות: {notesApi.error}
        </p>
      )}
      <ChordSheet
        {...sheetProps}
        remarks={{
          notes: shownNotes,
          visibility,
          onVisibilityChange,
          onToggleMarking: canWrite
            ? () => {
                setSelection(null);
                setAttaching(null);
                onMarkingChange(!marking);
              }
            : undefined,
          marking: marking || !!attaching,
          selection: activeSelection,
          onTap: handleTap,
        }}
      />
      {attaching && (
        <div className="sheet-mark-bar" role="status">
          <span>{attaching.kind === 'highlight' ? 'הקש על המילה שאליה לחבר את הסימון' : 'הקש על השורה שאליה לחבר את ההערה'}</span>
          <button type="button" className="btn btn-secondary" onClick={() => setAttaching(null)}>
            ביטול
          </button>
        </div>
      )}
      {activeSelection && !attaching && (
        <SheetMarkBar
          color={color}
          onColor={setColor}
          scopes={scopes}
          scope={scope}
          onScope={setScope}
          onHighlight={addHighlight}
          onAddNote={() => {
            setEditor({ startPair: activeSelection.pair });
            setSelection(null);
          }}
          onCancel={() => setSelection(null)}
        />
      )}
      {editor && (
        <SheetNoteEditor
          key={editor.noteId ?? `new-${editor.startPair}`}
          note={editing}
          startPair={editor.startPair}
          maxPair={rawPairs.length - 1}
          lineText={(i) => pairAnchor(rawPairs[i])}
          scopes={editor.noteId ? [] : scopes}
          defaultColor={color}
          onSave={saveDraft}
          onDelete={
            editing
              ? () => {
                  notesApi.remove(editing.id);
                  setEditor(null);
                }
              : undefined
          }
          onClose={() => setEditor(null)}
        />
      )}
      {myOrphans.length > 0 && (
        <section className="orphan-notes">
          <h4>הערות שאיבדו את מקומן</h4>
          <p className="muted">השורה שעליה נכתבו השתנתה או נמחקה מהגיליון.</p>
          <ul>
            {myOrphans.map((n) => (
              <li key={n.id} className={`orphan-note note-${n.color}`}>
                <div>
                  <span className="sheet-note-scope">{n.memberId ? '👤' : '🎵'}</span>{' '}
                  <span dir="auto">{n.kind === 'note' ? n.text : 'סימון'}</span>
                  <div className="sheet-note-quote" dir="auto">
                    {n.anchor || '(שורה ריקה)'}
                  </div>
                </div>
                <div className="orphan-actions">
                  <button type="button" className="text-btn" onClick={() => setAttaching(n)}>
                    חבר לשורה
                  </button>
                  <button type="button" className="text-btn danger" onClick={() => notesApi.remove(n.id)}>
                    מחק
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
