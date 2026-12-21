import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { SheetPair } from '../utils/chordSheet';
import { estimateFit, MIN_FIT_FONT_PX } from '../utils/sheetFit';

/** Column gap in fit mode; must match `.sheet-cols` column-gap in index.css. */
export const FIT_GAP_PX = 24;
const SHRINK = 0.96;
const MAX_STEPS = 40;
/** Scroll fallback: one column sized to the width, but not huge (a long song would mean a lot of scrolling). */
const MAX_SCROLL_FONT_PX = 24;

export interface SheetFit {
  columns: number;
  fontPx: number;
  /** Even the minimum font doesn't fit: one column that scrolls vertically instead. */
  overflow: boolean;
}

interface FitState extends SheetFit {
  key: string;
  steps: number;
  done: boolean;
  /** Starting font for the scroll fallback: the widest-line limit for one column. */
  scrollFontPx: number;
}

/** Any pair pushed outside the column box (extra columns / below), or any line wider than its column. */
function measure(cols: HTMLElement): { tooWide: boolean; outside: boolean } {
  const box = cols.getBoundingClientRect();
  let tooWide = false;
  let outside = false;
  for (const pair of Array.from(cols.children) as HTMLElement[]) {
    const r = pair.getBoundingClientRect();
    if (r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1) outside = true;
    for (const line of Array.from(pair.children) as HTMLElement[]) {
      if (line.scrollWidth > line.clientWidth + 1) tooWide = true;
    }
    if (tooWide && outside) break;
  }
  return { tooWide, outside };
}

/**
 * Fit-to-screen: picks columns and font so the whole sheet fits `boxRef` (which must have a definite size),
 * starting from the pure estimate and shrinking 4% at a time until the real layout has no overflow.
 * Re-runs when the content, chords visibility, box size (resize/rotation, toolbar) or fonts change.
 */
export function useSheetFit(
  enabled: boolean,
  boxRef: RefObject<HTMLElement | null>,
  colsRef: RefObject<HTMLElement | null>,
  pairs: SheetPair[],
  showChords: boolean,
  /** Remarks drawn on the sheet: their bubble count feeds the estimate, their signature triggers a re-fit. */
  extra: { lines: number; key: string } = { lines: 0, key: '' },
): SheetFit | null {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [fontsTick, setFontsTick] = useState(0);
  const [fit, setFit] = useState<FitState | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!enabled || !el) return;
    const observer = new ResizeObserver(() => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setBox((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, boxRef]);

  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => !cancelled && setFontsTick((t) => t + 1));
    return () => {
      cancelled = true;
    };
  }, []);

  const key =
    enabled && box && box.w > 0 && box.h > 0
      ? `${box.w}x${box.h}|${showChords ? 1 : 0}|${fontsTick}|${extra.key}|${pairs.map((p) => `${p.chords}\n${p.lyrics}`).join('\n')}`
      : null;

  // Derive a fresh estimate whenever the inputs change (setState during render, React's derived-state pattern).
  if (key && box && fit?.key !== key) {
    const estimate = estimateFit({
      pairs,
      showChords,
      boxWidth: box.w,
      boxHeight: box.h,
      gapPx: FIT_GAP_PX,
      extraLines: extra.lines,
    });
    const oneColumn = estimateFit({ pairs, showChords, boxWidth: box.w, boxHeight: Infinity, gapPx: FIT_GAP_PX, maxColumns: 1 });
    const scrollFontPx = Math.min(MAX_SCROLL_FONT_PX, oneColumn.fontPx);
    setFit({ key, ...estimate, overflow: false, steps: 0, done: false, scrollFontPx });
  }

  // Correct against the real layout before paint: the estimate is a little optimistic.
  useLayoutEffect(() => {
    const cols = colsRef.current;
    if (!fit || fit.done || !cols) return;
    const { tooWide, outside } = measure(cols);
    // In the scroll fallback the height is free, so only line width matters.
    const fits = fit.overflow ? !tooWide : !tooWide && !outside;
    let next: FitState;
    if (fits) {
      next = { ...fit, done: true };
    } else if (fit.fontPx > MIN_FIT_FONT_PX && fit.steps < MAX_STEPS) {
      next = { ...fit, fontPx: Math.max(MIN_FIT_FONT_PX, fit.fontPx * SHRINK), steps: fit.steps + 1 };
    } else if (!fit.overflow) {
      // Doesn't fit even at the minimum font. Balanced columns + scrolling would mean scrolling back up
      // between columns mid-song, so fall back to one column, as large as the width allows, and scroll.
      next = { ...fit, overflow: true, columns: 1, fontPx: fit.scrollFontPx, steps: 0 };
    } else {
      next = { ...fit, done: true };
    }
    // The result depends on the laid-out DOM, so it can only be computed here; bounded by MAX_STEPS, before paint.
    // oxlint-disable-next-line react/set-state-in-effect
    setFit(next);
  }, [fit, colsRef]);

  if (!key || !fit || fit.key !== key) return null;
  return { columns: fit.columns, fontPx: fit.fontPx, overflow: fit.overflow };
}
