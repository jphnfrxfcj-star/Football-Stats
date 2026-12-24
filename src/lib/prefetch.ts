import { cachedRead } from './read-cache';
import { readFixtures, readProgram } from './program-read';

const isLive = import.meta.env.VITE_DEMO_MODE === 'false';

/**
 * Start the first reads a screen needs, through the same shared cache the screen uses.
 * Used for a direct page load (before React) and for the first in-app visit to a screen,
 * so data and lazily loaded screen code arrive in parallel. Screens join these promises
 * and keep their own error handling; nothing here retries or reports errors.
 */
export function prefetchScreen(path: string, selectedDate?: string) {
  if (!isLive) return;
  const today = new Date().toISOString().slice(0, 10);
  let date = selectedDate ?? today;
  if (path === '/odds') {
    // Match OddsPage's supported range, without loading its UI in the early entry.
    const last = new Date(Date.parse(today) + 13 * 86400000).toISOString().slice(0, 10);
    // Further ahead Odds displays only the separately loaded CL list.
    if (date > last) return;
    if (date < today) date = today;
  }
  if (path === '/') void readProgram(date).catch(() => {});
  if (path === '/analyse') void readFixtures(date).catch(() => {});
  if (path === '/odds' || (path === '/analyse' && date >= today))
    void cachedRead('odds-board?date=' + date + '&days=1', undefined, false, 15000).catch(() => {});
  if (/^\/match\/[a-zA-Z0-9.-]{1,100}$/.test(path))
    void cachedRead(path.slice(1) + '/analysis').catch(() => {});
}
