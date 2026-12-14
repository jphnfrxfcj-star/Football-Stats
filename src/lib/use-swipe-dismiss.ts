import { useEffect, useRef } from 'react';

/** The nearest scrollable element between the touch target and the sheet. */
function scroller(target: EventTarget | null, sheet: HTMLElement) {
  for (
    let el = target as HTMLElement | null;
    el && el !== sheet.parentElement;
    el = el.parentElement
  ) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}

/**
 * Lets a bottom sheet follow the finger downwards and close when it is pulled far
 * or fast enough. Only on sheet layouts (phone and tablet); a scrolled list inside
 * the sheet scrolls back to the top first, as on native sheets.
 */
export function useSwipeDismiss<T extends HTMLElement>(
  onClose: () => void,
  active = true,
  query = '(max-width: 1050px)',
) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet || !active) return;
    let startY = 0;
    let startTime = 0;
    let dy = 0;
    let state: 'idle' | 'pending' | 'dragging' = 'idle';
    const reset = () => {
      sheet.style.transition = 'transform 180ms ease-out';
      sheet.style.transform = '';
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !matchMedia(query).matches) return;
      const inner = scroller(event.target, sheet);
      if (inner && inner.scrollTop > 0) return;
      startY = event.touches[0].clientY;
      startTime = event.timeStamp;
      dy = 0;
      state = 'pending';
    };
    const move = (event: TouchEvent) => {
      if (state === 'idle') return;
      dy = event.touches[0].clientY - startY;
      if (state === 'pending') {
        if (dy < 0) {
          state = 'idle'; // an upward swipe scrolls the content
          return;
        }
        if (dy < 6) return;
        state = 'dragging';
        sheet.style.transition = 'none';
      }
      event.preventDefault();
      sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };
    const end = (event: TouchEvent) => {
      if (state !== 'dragging') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const speed = dy / Math.max(1, event.timeStamp - startTime);
      if (dy > 90 || (dy > 30 && speed > 0.5)) {
        sheet.style.transition = 'transform 160ms ease-in';
        sheet.style.transform = 'translateY(100%)';
        window.setTimeout(() => close.current(), 150);
      } else reset();
    };
    sheet.addEventListener('touchstart', start, { passive: true });
    sheet.addEventListener('touchmove', move, { passive: false });
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', reset);
    return () => {
      sheet.removeEventListener('touchstart', start);
      sheet.removeEventListener('touchmove', move);
      sheet.removeEventListener('touchend', end);
      sheet.removeEventListener('touchcancel', reset);
      sheet.style.transform = '';
      sheet.style.transition = '';
    };
  }, [active, query]);
  return ref;
}
