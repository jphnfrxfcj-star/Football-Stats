import type { Locator } from '@playwright/test';

/** Drags a finger down over the element with synthetic touch events. */
export async function swipeDown(target: Locator, distance: number, steps = 8) {
  await target.evaluate(
    (el, { distance, steps }) => {
      const box = el.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + 20;
      const touch = (dy: number) =>
        new Touch({ identifier: 1, target: el, clientX: x, clientY: y + dy });
      const fire = (type: string, dy: number) =>
        el.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: type === 'touchend' ? [] : [touch(dy)],
            changedTouches: [touch(dy)],
          }),
        );
      fire('touchstart', 0);
      for (let i = 1; i <= steps; i++) fire('touchmove', (distance * i) / steps);
      fire('touchend', distance);
    },
    { distance, steps },
  );
}
