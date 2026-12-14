import { useEffect, type RefObject } from 'react';

let locks = 0;
let saved = { overflow: '', paddingRight: '' };
const sheets = new Set<HTMLElement>();

/** A scrollable element inside the sheet that can still move in this direction. */
function canScroll(target: EventTarget | null, sheet: HTMLElement, dy: number) {
  for (let el = target as HTMLElement | null; el && sheet.contains(el); el = el.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
    if (el.scrollHeight <= el.clientHeight) continue;
    if (dy > 0 && el.scrollTop > 0) return true; // finger down: content scrolls up
    if (dy < 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
  }
  return false;
}

let startY = 0;
const onStart = (event: TouchEvent) => {
  startY = event.touches[0]?.clientY ?? 0;
};
// Touch scrolling outside the open sheet, or past the ends of its content, is blocked
// so the page behind it stays put (overflow: hidden alone is not enough on iOS).
const onMove = (event: TouchEvent) => {
  if (!event.cancelable) return;
  const dy = (event.touches[0]?.clientY ?? 0) - startY;
  const sheet = [...sheets].find((s) => s.contains(event.target as Node));
  if (!sheet || !canScroll(event.target, sheet, dy)) event.preventDefault();
};

/**
 * Keeps the page behind an open sheet or dialog from scrolling. Several sheets may
 * lock at once; the page is released when the last one closes.
 */
export function useScrollLock(
  active: boolean,
  sheet: RefObject<HTMLElement | null>,
  query = 'all',
) {
  useEffect(() => {
    const el = sheet.current;
    if (!active || !el || !matchMedia(query).matches) return;
    sheets.add(el);
    if (locks++ === 0) {
      const root = document.documentElement;
      saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
      // Keep the width the same when the desktop scrollbar disappears.
      const gutter = innerWidth - root.clientWidth;
      root.style.overflow = 'hidden';
      if (gutter > 0) root.style.paddingRight = `${gutter}px`;
      document.addEventListener('touchstart', onStart, { passive: true });
      document.addEventListener('touchmove', onMove, { passive: false });
    }
    return () => {
      sheets.delete(el);
      if (--locks === 0) {
        const root = document.documentElement;
        root.style.overflow = saved.overflow;
        root.style.paddingRight = saved.paddingRight;
        document.removeEventListener('touchstart', onStart);
        document.removeEventListener('touchmove', onMove);
      }
    };
  }, [active, sheet, query]);
}
