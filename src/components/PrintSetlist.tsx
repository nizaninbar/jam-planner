import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Song } from '../types/band';

// CSS px at 96dpi. The height is well under A4's 297mm so that margins added by the printer or
// browser (iOS adds its own header/footer) don't push a last row to page 2.
const PX_PER_MM = 96 / 25.4;
const MAX_HEIGHT = 255 * PX_PER_MM;
const MIN_FONT = 24; // 18pt
const MAX_FONT = 64; // 48pt
/** Two columns read worse, so they must buy a clearly larger font. */
const TWO_COLUMN_GAIN = 1.15;

/** Largest font (px) at which the list fits one page in this many columns, or null if none does. */
function largestFit(list: HTMLElement, columns: number): number | null {
  list.style.columnCount = String(columns);
  const names = Array.from(list.querySelectorAll<HTMLElement>('.print-setlist-name'));
  let best: number | null = null;
  let low = MIN_FONT;
  let high = MAX_FONT;
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    list.style.fontSize = `${size}px`;
    // A name may wrap, but a word wider than its row would be cut off.
    if (list.offsetHeight <= MAX_HEIGHT && names.every((n) => n.scrollWidth <= n.clientWidth)) {
      best = size;
      low = size + 1;
    } else {
      high = size - 1;
    }
  }
  return best;
}

function fit(list: HTMLElement) {
  const one = largestFit(list, 1);
  const two = largestFit(list, 2);
  // When neither fits, two columns at the smallest size run on to the fewest pages.
  const useTwo = one === null || (two !== null && two > one * TWO_COLUMN_GAIN);
  list.style.columnCount = useTwo ? '2' : '1';
  list.style.fontSize = `${(useTwo ? two : one) ?? MIN_FONT}px`;
}

/** The paper setlist: invisible on screen, and the only thing on the page when printing. */
export function PrintSetlist({ songs }: { songs: Song[] }) {
  const listRef = useRef<HTMLOListElement>(null);
  const text = songs.map((s) => s.name).join('\n');

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    fit(list);
    // The web font may still be loading (its Hebrew part loads only on demand); measure again with it.
    document.fonts.load(`700 ${MIN_FONT}px Rubik`, text).then(
      () => fit(list),
      () => {},
    );
  }, [text]);

  return createPortal(
    <div className="print-setlist">
      {/* Here and not in index.css so that it only applies while there is a setlist to print.
          No page margin keeps the browser's date/URL lines off the paper; the padding replaces it. */}
      <style>{'@page { size: A4; margin: 0; }'}</style>
      <ol ref={listRef}>
        {songs.map((song, index) => (
          <li key={song.id}>
            <span className="print-setlist-number">{index + 1}.</span>
            <span className="print-setlist-name">
              <bdi>{song.name}</bdi>
            </span>
          </li>
        ))}
      </ol>
    </div>,
    document.body,
  );
}
