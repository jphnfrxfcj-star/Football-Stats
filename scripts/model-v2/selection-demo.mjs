import { createServer } from 'vite';
import { selection } from './selection.mjs';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { createSelectionDemo } = await server.ssrLoadModule(
    '/tests/model-v2/fixtures/selection.ts',
  );
  const { matches, odds, options } = createSelectionDemo();
  const result = await selection(server, { matches, odds, ...options });
  console.log(JSON.stringify({ synthetic: true, ...result }, null, 2));
} finally {
  await server.close();
}
