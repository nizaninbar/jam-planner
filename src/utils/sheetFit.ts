import type { SheetPair } from './chordSheet';

/** Below this the sheet stops shrinking and scrolls instead (fit-to-screen mode). */
export const MIN_FIT_FONT_PX = 13;
/** Above this a short song would get comically large; it just leaves space. */
export const MAX_FIT_FONT_PX = 40;

export interface FitInput {
  /** The pairs as rendered (already transposed and filtered for lyrics-only). */
  pairs: SheetPair[];
  showChords: boolean;
  boxWidth: number;
  boxHeight: number;
  /** Gap between columns, px. */
  gapPx: number;
  /** Width of one monospace character, in em. Hebrew falls back to a proportional font; the DOM check corrects. */
  charWidthEm?: number;
  lineHeight?: number;
  maxColumns?: number;
  /** Lines added by remark bubbles, so the estimate starts close; the DOM correction does the rest. */
  extraLines?: number;
}

export interface FitResult {
  columns: number;
  fontPx: number;
}

/** A blank pair (no chords, no lyrics) is a section separator: one short line, not two. */
export function isBlankPair(pair: SheetPair): boolean {
  return !pair.chords.trim() && !pair.lyrics.trim();
}

/** Lines one pair takes on screen, matching ChordSheet's render. */
export function renderedLines(pair: SheetPair, showChords: boolean): number {
  if (isBlankPair(pair)) return 1;
  return showChords ? 2 : 1;
}

/**
 * First guess at the largest font where the whole sheet fits the box, trying 1..maxColumns columns.
 * Optimistic by design (pairs don't split across columns, so columns end a little short);
 * the caller then shrinks against the real DOM until nothing overflows.
 */
export function estimateFit({
  pairs,
  showChords,
  boxWidth,
  boxHeight,
  gapPx,
  charWidthEm = 0.6,
  lineHeight = 1.5,
  maxColumns = 3,
  extraLines = 0,
}: FitInput): FitResult {
  const longest = Math.max(
    1,
    ...pairs.map((p) => Math.max(p.lyrics.trimEnd().length, showChords ? p.chords.trimEnd().length : 0)),
  );
  const totalLines = Math.max(1, pairs.reduce((sum, p) => sum + renderedLines(p, showChords), 0) + extraLines);

  let best: FitResult = { columns: 1, fontPx: MIN_FIT_FONT_PX };
  let bestFont = -1;
  for (let n = 1; n <= maxColumns; n++) {
    const columnWidth = (boxWidth - (n - 1) * gapPx) / n;
    if (columnWidth <= 0) break;
    const byWidth = columnWidth / (longest * charWidthEm);
    const byHeight = boxHeight / (Math.ceil(totalLines / n) * lineHeight);
    const font = Math.min(byWidth, byHeight, MAX_FIT_FONT_PX);
    // Strictly greater: on a tie, fewer columns wins.
    if (font > bestFont + 0.01) {
      bestFont = font;
      best = { columns: n, fontPx: font };
    }
  }
  return { columns: best.columns, fontPx: Math.max(MIN_FIT_FONT_PX, Math.floor(best.fontPx * 10) / 10) };
}
