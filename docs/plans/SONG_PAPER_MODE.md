# Song page redesign: "Paper mode" (whole song on one screen) + remarks on the sheet

## Context
Some band members still play from printed paper instead of the app, for two reasons:
1. **They need to see the whole song at once while singing or playing.** The current sheet (`ChordSheet.tsx`) is one long column, so on a tablet you scroll mid-song. Paper shows the whole song on one page.
2. **They want their own remarks on the lyrics and chords**, in colors ("introduce the band here", "harmonies in this part", …). On paper they mark it up with pens and highlighters. The app has nothing like this.

Decisions made with the user (2026-12-21):
- Devices: **mostly tablets**. Multi-column, newspaper-style layout that fits the screen. Phones still work but are not the design target.
- Remarks: **two kinds**. *Personal* (any member, private to them, like `song_keys`) and *band* (admins write them, everyone sees them). Each viewer can show or hide each kind.
- A remark can be a **line note** (colored text bubble), a **word highlight** (colored marker over chosen words in a lyric or chord line), or a **line range** (a colored bar down the side of a block of lines, with a note).
- Free drawing with a finger or stylus was rejected: it breaks when font size, columns, transposition or the sheet text change.

Build it in **two PRs**, in this order. Each one is useful on its own.
- **Part A**: fit-to-screen (no backend change).
- **Part B**: remarks (new table `migrate_16`).

Before coding, read `docs/GOALS.md` (play-along sheet section), `docs/UX_REVIEW.md` and the `mobile-ui-ux` skill.

---

## Part A — "התאם למסך" (fit to screen) mode — Done (2026-12-21)
Built as planned; the as-built spec is in `docs/GOALS.md` ("Fit to screen"). Deviations: the too-long fallback is
one scrolling column (max 24px), not balanced multi-columns; the DOM correction runs in a layout effect (before paint)
rather than `requestAnimationFrame`; in full screen the "⋯" button sits in the top bar and the opened toolbar floats over the sheet.

### Behavior
- A new toolbar toggle, **"התאם למסך"** (fit to screen), in `ChordSheet`. It works in normal and full-screen views but is designed for full screen. The choice is remembered per device in `sheetPrefs.ts` (new `loadFitMode`/`saveFitMode`, same pattern as `loadShowChords`). Default: off.
- When it is on:
  - The sheet flows into **1–3 CSS columns** (`column-count`, `column-fill: auto`, `column-rule` hairline).
  - Each `.chord-pair` has `break-inside: avoid`, so a chord line never splits from its lyric line.
  - A blank pair (empty chords and empty lyrics, already the section separator in sheets) becomes a preferred column break point, via `break-before: auto` plus a small gap.
  - The font size is chosen **automatically** as the largest size at which the whole song fits the available box. The manual A−/A+ scale is ignored while fit mode is on. The display shows "אוטו׳ 85%" instead.
  - Horizontal scrolling is turned off (`overflow: hidden`). Vertical scrolling stays only as a fallback (see the minimum font below).
  - In full screen, the sticky toolbar collapses to a single small "⋯" button, so the sheet gets the space. Tapping it shows the toolbar again. This applies only while fit mode is on.
- RTL: with `dir="rtl"`, CSS columns already flow right to left. Verify with a Hebrew song.
- Below a **minimum readable size** (about 13px, as a constant), stop shrinking. Show a small hint, "השיר ארוך מדי למסך אחד – גלול", and let it scroll vertically. Page-turning is out of scope.
- Recompute on: sheet or `showChords` change, transposition (chords can get wider), viewport resize or rotation (`ResizeObserver` on the container), and fonts loading (`document.fonts.ready`).

### Fit algorithm — new pure module `src/utils/sheetFit.ts`
- `estimateFit({ pairs, showChords, boxWidth, boxHeight, gapPx, charWidthEm = 0.6, lineHeight = 1.5, maxColumns = 3 })` returns `{ columns, fontPx }`.
  - For each n from 1 to maxColumns, take the smaller of:
    - width limit: `(boxWidth - (n-1)*gap) / n / (longestLineChars * charWidthEm)`
    - height limit: `boxHeight / (ceil(totalRenderedLines / n) * lineHeight)`, where a pair counts as 2 lines with chords and 1 without, as in `ChordSheet`'s filter.
  - Pick the n with the largest font. On a tie, prefer fewer columns.
- `ChordSheet` (or a small hook, `useSheetFit` in `src/hooks/`) applies the estimate. It then **corrects using the DOM**: while `scrollHeight > clientHeight` or `scrollWidth > clientWidth`, scale down 4% at a time, at most about 10 steps, inside a `requestAnimationFrame`. The estimate gets close; the measurement guarantees the fit (`break-inside: avoid` makes the pure math slightly optimistic).
- In Part B, remark bubbles add rendered lines. The DOM correction step handles that automatically. Also count notes in the estimate so it starts close.

### Files
- `src/components/ChordSheet.tsx`: fit toggle, the column class, the font variable from the fit result, the collapsed toolbar.
- `src/utils/sheetFit.ts` (new, pure).
- `src/utils/sheetPrefs.ts`: the fit-mode preference.
- `src/components/SongDetail.tsx`: holds `fitMode` state, like `showChords`, so going in and out of full screen keeps it. The full-screen container must give the sheet a definite height: `.fs-body` is already `flex: 1`; in fit mode the sheet takes `height: 100%`.
- `src/index.css`: `.chord-sheet.fit { column-count: var(--sheet-columns); column-gap; column-rule; overflow: hidden; }` and `.chord-sheet.fit .chord-pair { break-inside: avoid; width: auto; }`. Note that `.chord-pair` currently has `width: max-content`, which must not apply in fit mode.

---

## Part B — Remarks (הערות) — Done (2026-12-21)
Built as planned; the as-built spec is in `docs/GOALS.md` ("Remarks on the sheet"). Deviations: a `SongSheet.tsx`
controller wraps `ChordSheet` (which stays the renderer) and `useSongNotes` holds the optimistic state; ranges are set
with the editor's stepper only (no tapping behind the modal); the mark bar is fixed at the bottom; marking mode shows
all notes whatever the visibility choice; `schema.sql` was not changed (pre-IAM base, see GOALS); `canEditPersonalNotes`
was folded into `canEditNote`; RLS also checks the song is in the note's band.

### Decision: keep the odd/even sheet format (Option A, chosen by the user on 2026-12-21)
The sheet stays one text block whose lines alternate: chords, lyrics, chords, lyrics. Remarks are **never written into the sheet text**. They live in `song_notes` and point at the sheet by **pair index**: pair 0 = rows 1–2, pair 1 = rows 3–4, and so on, as `parseChordSheet` numbers them. The `target` field says whether a highlight is on the chord row or the lyric row of the pair.

We considered and rejected two alternatives. Record both, with their reasons, in GOALS.md:
- **B: a `song_lines` table with one row per pair**, so each line has a stable id.
  - Gain: no anchor guessing.
  - Cost: the single-textarea editor (and pasting from chord sites) must become a line editor, and every existing sheet must be migrated.
  - Lines still can't wrap, so fit-to-screen gains nothing.
- **C: ChordPro-style chords inline in the lyrics** (`[Am]word`).
  - Gain: the only option that allows wrapped lines, which would mean better fit-to-screen.
  - Cost: hard RTL chord placement with proportional fonts, conversion of all sheets, error-prone editing.
  - If Part A shows that songs fit only at tiny fonts because lines can't wrap, revisit C as its own project.

We accept the known weakness of A: when an admin later inserts or deletes rows, pair indexes shift. The `anchor` re-matching and the orphaned-notes list handle that. Sheets rarely change once rehearsals start.

### ERD (one new table; no existing table changes)
```
bands 1──< songs 1──< song_notes >──0..1 members
  1                       │   (member_id null = band note)
  └──────────<────────────┘   (band_id, for RLS)
```

### Data model — `supabase/migrate_16_song_notes.sql` (idempotent, modeled on `migrate_14_song_keys.sql`)
```sql
create table if not exists song_notes (
  id text primary key,                         -- newId()
  band_id text not null references bands(id) on delete cascade,
  song_id text not null references songs(id) on delete cascade,
  member_id text references members(id) on delete cascade,  -- null = band note
  kind text not null check (kind in ('note','highlight')),
  start_pair integer not null,                 -- pair index in parseChordSheet() (NOT a raw text row)
  end_pair integer not null,                   -- = start_pair for one pair; > for a range
  target text check (target in ('lyrics','chords')),  -- highlight only
  start_pos integer, end_pos integer,          -- highlight: lyrics = char offsets [start,end); chords = chord-token indexes [start,end]
  text text,                                   -- note body (required for kind='note')
  color text not null default 'yellow',        -- palette key, not hex: yellow|green|blue|pink|orange|red
  anchor text not null default '',             -- snapshot of the start line (lyrics, else chords) for re-anchoring
  created_at timestamptz not null default now()
);
create index if not exists song_notes_song_idx on song_notes(band_id, song_id);
```
RLS (`my_role` and `my_member_id` come from `migrate_06`):
- select: `member_id is null and my_role(band_id) is not null` (band notes, for every role) **or** `member_id = my_member_id(band_id)` (your own).
- insert, update and delete: `(member_id is null and my_role(band_id) = 'admin') or member_id = my_member_id(band_id)`.
- Viewers can therefore write personal notes, the same choice as `song_keys`: a note is a personal aid, not band content.

Why some fields are designed this way:
- Chord highlights use **token indexes**, not columns, so they survive transposition: `transposeChordLine` moves columns but keeps the token order.
- Colors are stored as **palette keys** so each theme (light or dark) maps them to readable colors.
- `anchor` keeps notes attached when an admin edits the sheet (see below).

Also update `supabase/schema.sql` (the fresh-install schema) to match, as earlier migrations did, and `docs/BACKUP.md` if it lists tables.

### Types and data access
- `src/types/band.ts`: `SongNote { id, songId, memberId?: string /* undefined = band */, kind: 'note'|'highlight', startPair, endPair, target?: 'lyrics'|'chords', startPos?, endPos?, text?, color: NoteColor, anchor }` and `type NoteColor = …`. Notes are **not** part of `Band`. Personal notes are private per member, and loading them with `getBand` would mix scopes.
- `src/data/songNoteService.ts` (new; the only caller of `song_notes`, mirroring `songKeyService.ts`): `getSongNotes(bandId)` (RLS returns band notes plus mine), `addSongNote`, `updateSongNote`, `deleteSongNote`.
- `SongDetail` loads notes once per band, the same way as `getMySongShifts`, with an effect keyed on `bandId` and `memberId`. Mutations are optimistic and revert on failure, with an inline error, the same as `changeShift`. Saving does not use `apply`/`getBand`.
- `src/utils/permissions.ts`: `canEditBandNotes(role)` (admin) and `canEditPersonalNotes(memberId)` (any signed-in member).

### Pure logic — `src/utils/songNotes.ts` (new)
- `resolveNotes(pairs, notes)` returns `{ placed: Map<lineIndex, …>, orphaned: SongNote[] }`.
  - If the text at `start_pair` still equals `anchor`, keep the note there.
  - Otherwise, look for the nearest pair whose text equals `anchor` and move the whole range by the same offset.
  - If none matches, the note is **orphaned**. A range that runs past the end is clamped.
- `segmentLine(text, highlights)` splits a lyric line into `{text, color?}[]` segments; overlapping highlights take the newest one's color. `segmentChordLine(line, highlights)` does the same by token index on the transposed line.
- `wordBoundsAt(text, charIndex)` supports tap-to-select whole words.
- Keep these pure, with no React, so they are easy to check.

### Rendering (in `ChordSheet`, which receives `notes`, `visibility` and `onNoteAction` props)
- **Highlights**: the `<pre>` line is rendered as segments, with colored parts as `<mark class="hl hl-{color}">`. Monospace columns stay aligned because a mark only adds a background, with no padding.
- **Line note**: a compact colored bubble row (`.sheet-note.note-{color}`) **above** its start line, in the sans-serif UI font, wrapping, with a small icon showing whether it is personal (👤) or band (🎵). It is part of the `.chord-pair` block, so it stays in the same column as its line.
- **Range**: every pair in `[start, end]` gets `.in-range-{color}`, a 4px `border-inline-start` bar, with the bubble on the first line.
- **Visibility**: a toolbar control, "הערות: הכול / שלי / להקה / כבוי" (all / mine / band / off), remembered per device in `sheetPrefs.ts`. Default: all.
- **Orphaned notes**: a "הערות שאיבדו את מקומן" (remarks that lost their place) list under the sheet, shown only to their author or admins. Each shows the anchor text, with "Attach to a line" and "Delete" actions.
- With chords hidden, chord highlights are hidden too; notes on chord-only lines move to the next shown line.

### Editing interaction (touch-first, tablet)
- A **"✎ סימון"** (marking) toggle in the toolbar turns on *marking mode*. Outside marking mode the sheet is read-only, so a tap while playing never opens anything. In marking mode, lines show a faint tap affordance, and words are wrapped in tappable spans (only in this mode, to keep the normal render light).
- **Tap a word** to select it. Tapping another word **on the same line** extends the selection. A floating mini-bar then appears with the color swatches, "Highlight" and "Add note". Highlighting is always on one line; several highlights cover several lines. Use our own tap selection, **not** the browser's text selection, which is unreliable in RTL `<pre>` on touch.
- **Tap a line's margin** (or "Add note" from the mini-bar) to open a bottom-sheet modal (reuse the existing modal styling, e.g. `DayEditorModal`'s pattern) with:
  - the note text
  - a color swatch row (6 colors)
  - "Up to line …": tap a later line in the sheet behind the modal, or use a small stepper, to make it a range
  - scope: "Personal / Band". The scope control appears only for admins; for everyone else the note is personal.
  - Save / Delete
- **Tap an existing note or highlight** in marking mode to edit or delete it. A member can do this only for their own notes; an admin can also do it for band notes.
- Fit mode (Part A) can stay on during marking. Re-fit after each change.
- Admin sheet editing: when saving a changed `sheet` in the edit form, if notes become orphaned under `resolveNotes`, show a non-blocking toast with the count ("2 הערות איבדו מקום").

### Files (Part B)
- New: `supabase/migrate_16_song_notes.sql`, `src/data/songNoteService.ts`, `src/utils/songNotes.ts`, `src/components/SheetNoteEditor.tsx` (the bottom-sheet modal), and possibly `src/components/SheetMarkBar.tsx` (the floating color bar).
- Changed: `src/types/band.ts`, `src/components/ChordSheet.tsx`, `src/components/SongDetail.tsx`, `src/utils/sheetPrefs.ts`, `src/utils/permissions.ts`, `src/index.css` (the palette: `--note-yellow` and others, defined for both themes; check contrast for text on the highlight in dark mode), `supabase/schema.sql`.
- Legacy songs with no `sheet` (only `chords`/`lyrics`) **don't support remarks**. Show a hint suggesting the admin convert the song using the existing "העתק אקורדים ומילים לגיליון" (copy chords and lyrics to the sheet) button.

---

## Out of scope (record in GOALS.md)
Free drawing or ink; page-turning or a foot pedal; sharing personal notes with specific members; notes on songs without a sheet; printing or PDF export (it could reuse fit mode later); highlights spanning several lines.

## Documentation (same PR as the code, per CLAUDE.md)
- `docs/GOALS.md`: a new "Fit to screen" subsection and a "Remarks" subsection under Play-along sheet, with the decisions above and the *why*: Option A over B and C (see the Decision section), no freehand drawing, token-index chord highlights, the anchor snapshot, notes kept outside `Band`.
- `CLAUDE.md`: one line each for `sheetFit.ts`, `songNotes.ts`, `songNoteService.ts` and `migrate_16`.
- `README.md`: the Done list.
- `UX_REVIEW.md`: tick any related items.
- Tell the user to **run `migrate_16_song_notes.sql`** in the Supabase SQL editor before shipping Part B.

## Verification
- `npm run build` and `npm run lint` must pass.
- `npm run dev`, then open it on a tablet, or Chrome devtools at iPad sizes in landscape (1180×820) and portrait (820×1180), plus a phone size:
  - Part A:
    - A long Hebrew song in full screen with fit mode on: no scrolling; columns read right to left; no chord or lyric pair is split across columns.
    - Transpose +/−, hide chords, rotate the device: it re-fits each time.
    - A very long song: stops at the minimum font and shows the scroll hint.
    - Fit mode off: behaves exactly as before.
  - Part B, using two accounts (an admin and a member):
    - The admin adds a band note, a range and a highlight; the member sees them.
    - The member adds personal notes; the admin does **not** see them.
    - A viewer can add personal notes but sees no "Band" option.
    - Visibility toggle: all / mine / band / off.
    - Transpose: chord highlights stay on the same chords.
    - The admin inserts a line at the top of the sheet: notes follow their lines (re-anchored).
    - The admin deletes a noted line: the note appears in the orphaned list.
    - Light and dark themes are both readable.
- RLS check in the SQL editor, as a member: selecting from `song_notes` returns no other member's personal rows; inserting a row with `member_id null` is refused.
