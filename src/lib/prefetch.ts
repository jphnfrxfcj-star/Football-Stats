import { cachedRead } from './read-cache';
import { readProgram } from './program-read';

const isLive = import.meta.env.VITE_DEMO_MODE === 'false';
const day = () => new Date().toISOString().slice(0, 10);

/**
 * Start the first reads a screen needs, through the same shared cache the screen uses.
 * Used for a direct page load (before React) and for the first in-app visit to a screen,
 * so data and lazily loaded screen code arrive in parallel. Screens join these promises
 * and keep their own error handling; nothing here retries or reports errors.
 */
export function prefetchScreen(path: string) {
  if (!isLive) return;
  const date = day();
  if (path === '/') void readProgram(date).catch(() => {});
  if (path === '/analyse') void cachedRead('fixtures?date=' + date).catch(() => {});
  if (path === '/odds' || path === '/analyse')
    void cachedRead('odds-board?date=' + date + '&days=1', undefined, false, 15000).catch(() => {});
  if (/^\/match\/[a-zA-Z0-9-]{1,100}$/.test(path))
    void cachedRead(path.slice(1) + '/analysis').catch(() => {});
}
