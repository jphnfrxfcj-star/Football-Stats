import { cachedRead } from './lib/read-cache';

// Independent async entry. Start only the first screen's reads while React and CSS load.
// Consumers join the same promise and own their usual error handling and retries.
if (import.meta.env.VITE_DEMO_MODE === 'false') {
  const day = new Date().toISOString().slice(0, 10);
  const path = location.pathname;
  if (path === '/' || path === '/analyse') void cachedRead('fixtures?date=' + day).catch(() => {});
  if (path === '/odds' || path === '/analyse')
    void cachedRead('odds-board?date=' + day + '&days=1', undefined, false, 15000).catch(() => {});
  if (/^\/match\/[a-zA-Z0-9-]{1,100}$/.test(path))
    void cachedRead(path.slice(1) + '/analysis').catch(() => {});
}
