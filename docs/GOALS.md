# Goals

## Global goal
Jam Planner is a **band management assistant**: one shared place where a band runs its day-to-day.
It started as, and remains, the fastest way to see at a glance who's free and when. That calendar
is the first feature; more are added one at a time.

## Features
| Feature | Status |
| --- | --- |
| Availability calendar (who's free, gigs, rehearsals) | Done - unchanged |
| Playlists (songs, links, ordered lists, event link) | Done |
| Band-wide links (header strip) | Done |
| Multiple bands (header switcher; players in both) | Done - run `migrate_13` |
| Saved transposition per member per song (capo / favorite key) | Done - run `migrate_14` |
| Metronome per song (BPM + beats per bar, sound + beat dots) | Done - run `migrate_15` |
| Remarks on a song sheet: line notes, ranges, word/chord highlights; personal or band | Done - run `migrate_16` |
| "כלים" tab: standalone metronome (free BPM/beats, tap tempo) + band links; calendar/upcoming merged into one tab | Done |
| Printed setlist: a playlist's song names on one A4 page | Done |
| Open on another device (Settings: share/copy the app address, after a sign-in check; see `AUTH.md`) | Done |
| Anything beyond that | TBD |

### Metronome
- `songs.bpm` (20-300) and `songs.beats_per_bar` (1-12), both optional (`migrate_15_song_tempo.sql`). Admins edit them in the song edit form; the metronome shows in the song view and full-screen mode only when a BPM is set (beats default to 4).
- Engine `src/utils/metronome.ts` (`useMetronome`): Web Audio clicks scheduled on the audio clock with a 25 ms lookahead timer. A plain `setInterval` drifts audibly. Beat 1 is accented (higher pitch + filled dot). The AudioContext is created in the Play tap because mobile browsers block audio otherwise.
- Gotcha: `SongDetail` stays mounted across prev/next, so the song view's `Metronome` is remounted per song via a key. That key must be unique among its siblings (`metronome-${song.id}`): it once shared `key={song.id}` with `ChordSheet`, and React then kept old metronomes alive (stacked copies, beeping after leaving, previous BPM on the next song).
- Out of scope for now: subdivisions / note values (the display just says "N beats"), count-in, auto-start with the song, per-member tempo.

## Audience
The author's own band first, plus a second band that shares some players (multi-band, see
`docs/TECHNICAL.md#multiple-bands`). Self-signup is not a goal right now.

## Principles
- The calendar stays a first-class, visual view.
- Mobile-friendly is a requirement (see `.claude/skills/mobile-ui-ux/SKILL.md`).
- Hebrew RTL UI, dark theme.
- Supabase is the single source of truth.
- Small increments, real feedback from the band.

## Non-goals (for now)
- Multi-band self-signup / in-app band creation (bands are added with SQL).
- Cross-band availability sharing or conflict warnings (availability is per band).
- A native app.
- Hosting or streaming audio - recordings are links only.

## Roadmap
Nothing is currently committed; Playlists (v1) shipped. A UI/UX pass is queued in
`docs/UX_REVIEW.md` (3 phases).

Ideas, not scheduled and unprioritized: member add/rename UI, a middle availability state
("prefer not"), rehearsal-time suggestions, rehearsal attendance
confirmation, setlist extras, a recordings library.

## Done
- Dynamic band members, free navigation to any month
- Modern React SPA, mobile-friendly
- Each member edits their own availability directly on the calendar
- Shared Supabase backend (no per-browser localStorage)
- Dates can be marked as a gig (with a location) or a rehearsal (guided or band-only), optionally with a start time
- Upcoming events: a read-only list of every event from today onward, grouped by month
  (type, date, time, location, playlist); tapping one opens that day's editor over the list. Chose a list
  over a "next event" card above the calendar so the whole schedule is visible, not just one event.
  Since the tools-tab layout change it is a mode of the calendar tab (`CalendarTab.tsx`: a segmented
  לוח שנה | קרובים switch, last choice remembered per device in `utils/calendarPrefs.ts`), not its own tab.
  No schema change.
- Calmer look (2026-11-24): the groovy sunset/sticker style was too loud. Now one indigo accent on
  neutral surfaces, 1px borders and soft shadows, no sunburst, a subtle indigo header gradient (kept
  a little character on purpose). Dark mode is true black (OLED, good on a stage tablet); light is a
  warm cream (the original surfaces, calmer accent). Status colours (ok/missing/event/rehearsal) stay distinct but muted. The logo is the
  original vinyl-on-sunburst logo with muted colours and no pick. Mouse-wheel scrolling in the song view broke once because `overscroll-behavior: contain` on the (overflow-x:auto) sheet trapped vertical wheel scroll; only the x axis is contained now.
- Rehearsal-safe song view: swipe-between-tabs was removed (it fired by accident while playing; tabs
  are the navigation). The chord sheet has A−/A+ buttons (70–240%, remembered per device in
  localStorage `sheetFontScale`). Pinch-zoom is blocked only on the sheet (`touch-action: pan-x pan-y`)
  and horizontal overscroll is disabled while a sheet is shown. We did not add `user-scalable=no`
  globally (accessibility). The back gesture can't be blocked; it already steps song → list via
  `useHistoryNav`, so it doesn't leave the app. Rejected: a full "performance mode" toggle (more UI
  for little gain over the A−/A+ buttons).
- Full-screen song mode (2026-11-24): a "מסך מלא" button in the sheet toolbar (beside transpose, so no scrolling to find it) opens a fixed overlay with
  one slim bar (exit, prev/next song, title and position) and the scrolling sheet with its sticky
  transpose / A−/A+ / direction controls. Also requests browser fullscreen and a screen wake lock
  (both best-effort; iPhone Safari lacks fullscreen, the overlay still covers the page). Esc or the
  close button exits. It stays on while moving between songs of a playlist. State is local to
  `SongDetail`, not in history, so the back gesture still goes song → list.
- Playlists: reusable songs with lyrics/chords/structure/links, ordered playlists, optional event link
- Identity & access: admin-created personal invite link per member, optional Google attach for
  sign-in from any device, roles admin / member / viewer enforced by RLS

## Identity & access
- **Invite with no session (2026-12-06):** the link is parked, not claimed; the user picks sign-in (invite is added to their existing account, so all bands show) or "continue as new". Rejected: auto-claim anonymously (bug: second identity, one band only).
- **Roles:** `admin` (everything, plus member/account/invite management and future admin settings),
  `member` (create/edit/delete events, songs, links, playlists; edit only their own availability),
  `viewer` (read-only; may not be a band member). No account = no data.
- **Sign-in:** an admin creates a one-time, 7-day link per member (no need to know their Google
  account). Opening it creates an anonymous Supabase session bound to that member + role. The app
  then recommends attaching Google (`linkIdentity`, same user id) so any other device can use
  "Sign in with Google". A member may have several devices; claiming never kicks out another one.
- **Schema:** `member_accounts` (user -> band/member/role), `invites` (sha256 token hash), security
  definer functions `my_role`, `create_invite`, `claim_invite`, `admin_*`; see
  `supabase/migrate_06_add_iam.sql`. Client side: `src/data/authService.ts` (the only auth caller)
  and pure `src/utils/permissions.ts`.
- **Portability:** the Supabase-specific parts are that migration, `auth.uid()` in the policies and
  `authService.ts`; the rest of the app only sees an `Account { role, memberId }`.

## Playlists spec

### Entities
- **Playlist** - `name`, `description`, and an optional link to one **event** (a gig is the main
  use). One playlist per event: an event has at most one playlist, and a playlist has at most one
  event. Deleting the event unlinks the playlist; it is not deleted.
- **Song** - a standalone entity, reusable across playlists: `name`, `lyrics`, `chords`,
  `structure` (a text description of the song's structure), and a list of links. Edit it once and
  it changes everywhere it appears. A song also has an optional play-along `sheet` (see below);
  the older separate `chords`/`lyrics` fields stay and are shown when a song has no sheet.
- **Link** - belongs to a song, managed manually, any number per song: `description` (e.g.
  "Original", "Our rehearsal recording 2026-10") plus a `url`.
- **Playlist-song connection** - many-to-many: playlist + song + `position`. Every playlist is
  ordered, and the same song can sit at a different position in each list it belongs to.
  Reordering or removing a song in one playlist doesn't affect the others. Deleting a song removes
  it from all lists (with a confirmation).

All song fields except `name` are optional. URLs are validated as http(s).

### UX sketch
Playlists list -> playlist detail (ordered songs, reorder by dragging the ≡ handle in "ערוך סדר" mode (pointer events, works on touch, live preview, saved on release; no DnD library, HTML5 DnD doesn't work on touch) plus the up/down buttons, add an existing song or create a new
one; the linked events come below the songs) -> song view/edit (properties and links). A song page shows which playlists it's in. From an
event's day editor, show/create/link that event's playlist. Mobile-first and RTL.

### Printed setlist ("הדפסה") — Done
- For paper on stage before a gig: a button on the playlist page, for every role. The page holds only the
  numbered song names (band's choice: no title, date or header, to leave room for big type).
- `PrintSetlist.tsx` is portaled to `<body>`, laid out invisibly on screen and is the only thing printed
  (`window.print()`). Rejected: a PDF library (bundle size, Hebrew bidi trouble).
- Font size is measured in the DOM: the largest of 18-48pt that fits 180×255mm (deliberately less than
  A4, for printer/browser margins). Two columns only if that gives a font over 15% larger. A set too long
  for 18pt (over about 50 songs) runs on to page 2, in two columns.
- `@page` margin is 0 (padding instead) so Chrome prints no date/URL lines; it is rendered by the
  component so it doesn't affect printing other screens.
- Not verified: iOS, especially the installed (home screen) app, where `window.print()` has been unreliable.
- Printing song sheets (chords/lyrics) is still out of scope.

### Play-along sheet (chords above lyrics) — Done
- **Format**: one text block (`songs.sheet`, `migrate_11_add_song_sheet.sql`) whose lines strictly
  alternate: line 1 chords, line 2 lyrics, line 3 chords, ... Position alone decides the type (no
  chord detection). Two chord lines in a row = an empty lyrics line between them; an empty chord
  line = lyrics with no chords. Rendered monospace so chords stay above their words.
- **Direction**: a sheet containing Hebrew letters is laid out right-to-left as a whole (chords
  count from the right, so the first chord is over the first word); otherwise left-to-right. A
  button flips it manually (view and editor share it; not saved, resets per song).
- **Editing**: admins edit it in `SongDetail`'s edit mode; a one-tap button interleaves the legacy
  chords and lyrics fields into a starting sheet.
- **Transposition**: −/+ semitone buttons above the sheet shift every chord (root and slash bass),
  per viewer; the stored sheet is never changed. The shift is saved **per member per song**
  ("my key", e.g. for a capo) in table `song_keys` (`migrate_14_song_keys.sql`, one row per
  (song, member), no row = 0, RLS: a member reads/writes only their own row, any role). Server-side
  rather than localStorage so it follows the player across devices; per member (not per login)
  because a member can have several devices. Only `src/data/songKeyService.ts` touches the table;
  `SongDetail` loads the member's shifts once and saves each change (reverts + inline error on failure). The counter shows the shift in
  tones (shift ÷ 2: `+0.5` = one semitone, `-1.5` = three semitones down) since players think in
  tones; state and logic stay in semitones. Chords keep their column so they stay
  above their words. Sharps/flats follow the sheet's own accidentals (neutral guitar spelling
  otherwise). Logic: `transposePairs` in `src/utils/chordSheet.ts`.
- **Chords on/off**: an "אקורדים" toggle in the sheet toolbar hides every chord line (and the
  transpose controls, which do nothing then) so singers see lyrics only. Remembered per device
  (`src/utils/sheetPrefs.ts`, localStorage, default on), state held in `SongDetail` so full screen
  keeps it. Chord-only lines (intros/solos) are dropped in lyrics-only mode; the monospace `<pre>`
  layout is kept on purpose (no reflow: it would lose the line breaks and indentation people typed).
  All persistence is in `sheetPrefs.ts`, so moving it to a per-user server setting touches one file.
  Legacy `chords` field is hidden too when off.

### Fit to screen ("התאם למסך") — Done
Why: some members still play from paper because paper shows the whole song at once; on a tablet the
one-column sheet made them scroll mid-song. Part A of `docs/plans/SONG_PAPER_MODE.md` (Part B, remarks, is next).
- **Toggle** "התאם למסך: פועל/כבוי" in the sheet toolbar, per device (`sheetPrefs.ts` `loadFitMode`/`saveFitMode`,
  default off), state in `SongDetail` so full screen keeps it. Designed for full screen on a tablet; in the normal
  page the sheet box is the viewport height minus a reserve (`--fit-reserve`, more on phones for the bottom tabs).
- **Layout**: 1–3 CSS columns (`column-fill: auto`, hairline rule), each chord+lyric pair `break-inside: avoid`
  so a chord never splits from its lyric. A blank pair (section separator) renders as one empty line, a natural
  column start. RTL columns flow right to left on their own. `.chord-pair`'s `width: max-content` is off in fit mode.
- **Font**: automatic, the largest at which everything fits; A−/A+ is replaced by an "אוטו׳ NN%" readout (the
  manual scale is kept for when fit is off). `estimateFit` (`src/utils/sheetFit.ts`, pure) tries 1..3 columns
  from the longest line and the rendered line count and picks the largest font (ties → fewer columns); then
  `useSheetFit` (`src/hooks/useSheetFit.ts`) shrinks 4% at a time in a layout effect (before paint) until no pair
  sits outside the box and no line is wider than its column. The estimate alone is not enough: Hebrew falls back
  from the monospace font to a proportional one, and unbreakable pairs leave columns short.
- **Re-fits** on sheet/transpose/chords-toggle change, box resize (rotation, metronome; `ResizeObserver`) and
  `document.fonts.ready`.
- **Too long**: below 13px (`MIN_FIT_FONT_PX`) it stops shrinking, shows "השיר ארוך מדי למסך אחד – גלול" and
  falls back to **one** column as wide as the lines allow (max 24px) that scrolls. Rejected: keeping balanced
  multi-columns with scrolling, which means scrolling back up between columns mid-song. Page turning is out of scope.
- **Full screen**: in fit mode the toolbar folds behind a "⋯" button in the top bar; opened, it floats over the
  sheet (absolute) instead of pushing it, so opening it does not re-fit the song.
- Checked with headless Playwright at 1180×820, 820×1180 and 390×844 (Hebrew song, short/medium/very long):
  no pair outside the box, no clipped line, right-to-left column order, re-fit on chords/rotation, no console errors.
  Not checked on a real tablet.

### Remarks on the sheet ("הערות") — Done
Why: the other reason members kept paper is marking it up with pens and highlighters ("introduce the band here",
"harmonies in this part"). Part B of `docs/plans/SONG_PAPER_MODE.md`.
- **Kinds**: a *line note* (coloured text bubble above its line), a *range* (a line note whose `endPair` is later:
  a coloured bar down the side of every pair it covers, bubble on the first), and a *highlight* (coloured marker
  over chosen words of one lyric row or chord row). Six palette colours (`yellow|green|blue|pink|orange|red`).
- **Scopes**: *personal* (any role with a member id, private to its author, like `song_keys`; viewers too, since a
  note is a personal aid, not band content) and *band* (admins write, everyone in the band reads). Admins who are
  also members pick the scope when creating; scope never changes afterwards. Each viewer chooses which to show:
  "הערות: הכול / שלי / להקה / כבוי" in the toolbar, per device (`sheetPrefs.ts`, default all). Marking mode
  shows all regardless, so you never mark on top of a note you can't see.
- **Storage**: table `song_notes` (`migrate_16_song_notes.sql`), `member_id null` = band note. RLS: read = band
  notes for any role + your own; write = band notes for admins, personal only as yourself; insert/update also
  require the song to be in the same band. Only `src/data/songNoteService.ts` touches it (it treats an empty
  update/delete result as refused, since RLS hides rather than errors). Not added to `schema.sql`: that file is
  the pre-IAM base (no `my_role` yet) and, like `song_keys`, the table only exists via its migration.
- **Notes are not part of `Band`**: personal notes are private per member, so loading them through `getBand` would
  mix scopes. `useSongNotes` (`src/hooks/`) loads the band's notes once per band/member; changes are optimistic and
  revert with an inline error (not via `apply`/`getBand`).
- **Pointing at the sheet — Option A (chosen)**: the sheet stays one text block of alternating chord/lyric rows; notes
  are never written into it. They point by **pair index** (pair 0 = rows 1–2, as `parseChordSheet` numbers them) and
  keep an `anchor`, a snapshot of the start pair's text (lyrics, else chords). `resolveNotes` (`src/utils/songNotes.ts`)
  keeps a note where the anchor still matches, else moves it (whole range) to the nearest pair with that text (so
  rows inserted/deleted above it are followed), else marks it **orphaned**. Anchors are matched on the untransposed
  sheet. Known weakness accepted: editing the anchored line itself orphans the note; sheets rarely change once
  rehearsals start. Rejected:
  - **B: a `song_lines` table, one row per pair** (stable ids, no anchor guessing) — the single-textarea editor
    (and pasting from chord sites) would become a line editor, every sheet would need migrating, and lines still
    couldn't wrap, so fit-to-screen gains nothing.
  - **C: ChordPro inline chords (`[Am]word`)** — the only option allowing wrapped lines (better fit-to-screen), but
    RTL chord placement with proportional fonts is hard, all sheets would need converting, and editing is
    error-prone. Revisit as its own project if songs only fit at tiny fonts because lines can't wrap.
- **Highlights**: lyrics use char offsets `[start, end)`; chords use chord-**token** indexes `[start, end]` so they
  survive transposition (`transposeChordLine` moves columns but keeps token order). Rendered as `<mark>` with a
  background only (no padding) so monospace columns stay aligned; overlapping highlights: newest wins. With chords
  hidden, chord highlights hide too and bubbles on chord-only lines move to the next shown line.
- **Colours** are stored as palette keys, mapped per theme in `index.css` (`--note-<key>` solid for bars/swatches,
  `--note-<key>-bg` translucent fill under text), so both themes stay readable.
- **Editing (touch-first)**: "✎ סימון" toggles marking mode; outside it the sheet ignores taps (no accidental popups
  while playing). In marking mode words/chords become tap targets (spans only in this mode, to keep the normal
  render light): tap a word to select it, tap another on the same row to extend; a bar fixed at the bottom
  (`SheetMarkBar.tsx`) offers colour, scope (admins), "סמן" (highlight) and "הוסף הערה". Tapping empty space on a
  line opens the note editor (`SheetNoteEditor.tsx`, modal / bottom sheet on phones): text, colour, "עד שורה" stepper
  for a range, scope (admins), save/delete. Tapping an existing note or highlight you may edit opens it. Our own tap
  selection, not the browser's: text selection is unreliable in RTL `<pre>` on touch. The plan's "tap a later line
  behind the modal" for ranges was replaced by the stepper alone (the modal covers the sheet on phones).
- **Orphans**: listed under the sheet ("הערות שאיבדו את מקומן", only to whoever can edit them: their author, or
  admins for band notes) with the anchor text, "חבר לשורה" (then tap a line, or a word for a highlight) and "מחק".
  When an admin saves a sheet edit that orphans notes, a toast says how many.
- **Fit mode**: bubbles add lines; their count feeds `estimateFit` (`extraLines`) and their signature re-triggers
  the fit; the DOM correction does the rest.
- **Legacy songs** (only `chords`/`lyrics`, no `sheet`) don't support remarks; admins see a hint to convert with
  "העתק אקורדים ומילים לגיליון".
- **Out of scope**: free drawing/ink (breaks when font size, columns, transposition or the text change), page turning
  or a foot pedal, sharing personal notes with specific members, notes on songs without a sheet, printing/PDF
  (could reuse fit mode later), highlights spanning several lines.
- Checked with headless Playwright against a mocked `song_notes` API (48 checks): resolve/segment/token logic,
  rendering, visibility modes, transpose and chords-off, highlight/note/range create, edit, delete, orphan
  re-attach, insert-above re-anchoring and delete-line orphaning with the toast, member/viewer/no-member
  permissions, failed-write revert, fit mode at 1180×820, 820×1180 and 390×844 in both themes, 44px mark-bar
  targets. Not checked: real Supabase RLS (run the SQL check below), a real tablet.
- **RLS check** after running the migration, in the SQL editor as a member (or via the app): selecting from
  `song_notes` returns no other member's personal rows; inserting a row with `member_id null` is refused.

### Band-wide links — Done
- Same shape as song links (description + http(s) URL, opens in a new tab) but for the whole band:
  shared drive, group chat, rehearsal-room site. Table `band_links` (`migrate_12_band_links.sql`),
  `Band.links`, `addBandLink` / `deleteBandLink` in `bandService.ts`.
- **Placement**: a card in the "כלים" (tools) tab (`BandLinks.tsx` inside `ToolsView.tsx`). It first
  lived in a collapsible strip under the header (a new tab was rejected then because the nav was
  already 5 tabs); merging calendar + upcoming into one tab freed a slot, so the strip was removed.
- **Access**: everyone in the band reads; admins add/delete (RLS + `canEditContent`). No reordering
  or editing in place (delete and re-add), like song links.
- The link list + add form is the shared `LinkList.tsx`, also used by `SongDetail`.

### Out of scope for v1
Audio upload/playback, per-member parts, lyrics import, a saved per-song key.

### Implementation notes
- **Types** (`src/types/band.ts`): `Link { id, description, url }`,
  `Song { id, name, lyrics?, chords?, structure?, sheet?, links: Link[] }`,
  `Playlist { id, name, description, entries: { songId, position }[] }`. `Band` gains
  `songs` and `playlists`.
- **Schema** (new additive migration, like `supabase/migrate_01_*`):
  - `songs(id, band_id, name, lyrics, chords, structure)`
  - `song_links(id, song_id fk cascade, position, description, url)`
  - `playlists(id, band_id, name, description)`; events link to a playlist via
    `gigs.playlist_id` (fk, on delete set null) so one playlist can serve many events
    (the events table is still named `gigs`; see `supabase/migrate_05_*`)
  - `playlist_songs(playlist_id fk cascade, song_id fk cascade, position,
    primary key (playlist_id, song_id), unique (playlist_id, position) deferrable)`
  - RLS open like the other tables until auth exists.
- **Service**: `src/data/bandService.ts` stays the only Supabase caller. Add CRUD for
  songs/links/playlists and a reorder operation, re-fetching `getBand` as today. Use explicit FK
  hints in embeds - the new many-to-many paths make PostgREST embeds ambiguous (PGRST201).
- **Logic**: pure helpers (ordering, "playlists containing a song") live in `src/utils/`, not in
  components.
