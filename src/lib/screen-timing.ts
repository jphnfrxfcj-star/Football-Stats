import { useLayoutEffect } from 'react';

const screens = {
  program: '/',
  'program-odds': '/',
  'odds-board': '/odds',
  picker: '/analyse',
  'picker-board': '/analyse',
} as const;

type Result = keyof typeof screens;

// The first screen includes document loading. A new navigation or date selection
// supersedes pending frames, including those from screens retained off-DOM.
let visit = { start: 0, measured: new Set<Result>() };
export function startScreenTiming() {
  visit = { start: performance.now(), measured: new Set<Result>() };
}

export function useResultTiming(result: Result, date: string, ready: boolean) {
  const current = visit;
  useLayoutEffect(() => {
    const visible = () =>
      current === visit && !document.hidden && location.pathname === screens[result];
    if (!ready || !visible() || current.measured.has(result)) return;
    // Allow a paint opportunity after React's commit. This approximates when
    // results appear, not an exact display timestamp.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!visible()) return;
        current.measured.add(result);
        try {
          const name = 'matchday:' + result;
          if (performance.getEntriesByName(name, 'measure').length >= 50)
            performance.clearMeasures(name);
          performance.measure(name, { start: current.start, end: performance.now() });
        } catch {
          // Older browsers may not support numeric User Timing options.
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [current, result, date, ready]);
}
