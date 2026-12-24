import { afterEach, expect, it, vi } from 'vitest';

const prefetch = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prefetch', () => ({ prefetchScreen: prefetch }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

it.each([
  ['/', []],
  ['/odds', ['odds.js', 'odds.css']],
  ['/analyse', ['picker.js']],
  ['/match/free-fixture-42', ['match.js']],
  ['/match/free-fixture-2026-standard-vs-st.-gilloise', ['match.js']],
  ['/match/invalid/id', []],
] as const)('starts data and only the requested screen assets on %s', async (pathname, files) => {
  const links: HTMLLinkElement[] = [];
  vi.stubGlobal('location', { pathname });
  vi.stubGlobal('document', {
    querySelector: () => ({
      dataset: { oddspage: 'odds.js odds.css', matchpicker: 'picker.js', matchpage: 'match.js' },
    }),
    createElement: () => ({}),
    head: { append: (link: HTMLLinkElement) => links.push(link) },
  });
  await import('../src/early-load');
  expect(prefetch).toHaveBeenCalledExactlyOnceWith(pathname);
  expect(links.map((l) => [l.href, l.rel, l.as])).toEqual(
    files.map((file) => [
      '/' + file,
      file.endsWith('.css') ? 'preload' : 'modulepreload',
      file.endsWith('.css') ? 'style' : undefined,
    ]),
  );
});
