import { prefetchScreen } from './lib/prefetch';

// Independent async entry. Start only the first screen's reads while React and CSS load.
// Consumers join the same promise and own their usual error handling and retries.
prefetchScreen(location.pathname);

// Fetch only the requested screen while React starts. React.lazy still owns
// module execution and stylesheet application on first render.
const path = location.pathname;
const pages = document.querySelector<HTMLScriptElement>('script[data-oddspage]')?.dataset;
const assets =
  path === '/odds'
    ? pages?.oddspage
    : path === '/analyse'
      ? pages?.matchpicker
      : /^\/match\/[a-zA-Z0-9.-]{1,100}$/.test(path)
        ? pages?.matchpage
        : undefined;
for (const asset of assets?.split(' ') ?? []) {
  const hint = document.createElement('link');
  hint.href = '/' + asset;
  if (asset.endsWith('.css')) {
    hint.rel = 'preload';
    hint.as = 'style';
  } else hint.rel = 'modulepreload';
  hint.crossOrigin = '';
  document.head.append(hint);
}
