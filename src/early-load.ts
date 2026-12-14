import { prefetchScreen } from './lib/prefetch';

// Independent async entry. Start only the first screen's reads while React and CSS load.
// Consumers join the same promise and own their usual error handling and retries.
prefetchScreen(location.pathname);
