import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Keep the data bootstrap separate. Vite otherwise combines HTML module scripts
// into the React entry and the first request waits for the entire app.
export default defineConfig(({ mode }) => {
  const live = loadEnv(mode, process.cwd()).VITE_DEMO_MODE === 'false';
  return {
    plugins: [
      react(),
      {
        name: 'matchday-early-load',
        apply: 'build' as const,
        transformIndexHtml(html, ctx) {
          if (!live) return html;
          const entry = Object.values(ctx.bundle ?? {}).find(
            (item) => item.type === 'chunk' && item.isEntry && item.name === 'early',
          );
          if (!entry) throw new Error('Missing data bootstrap');
          // Pass hashed URLs to the small bootstrap without importing page
          // components into a second entry and splitting the homepage bundle.
          const screens: Record<string, string> = {};
          for (const chunk of Object.values(ctx.bundle ?? {})) {
            if (
              chunk.type !== 'chunk' ||
              !['OddsPage', 'MatchPicker', 'MatchPage'].includes(chunk.name)
            )
              continue;
            screens['data-' + chunk.name.toLowerCase()] = [
              chunk.fileName,
              ...(chunk.viteMetadata?.importedCss ?? []),
            ].join(' ');
          }
          return [
            {
              tag: 'script',
              attrs: {
                type: 'module',
                async: true,
                src: '/' + entry.fileName,
                ...screens,
              },
              injectTo: 'head-prepend' as const,
            },
          ];
        },
      },
    ],
    build: live
      ? {
          rolldownOptions: {
            input: { index: 'index.html', early: 'src/early-load.ts' },
          },
        }
      : {},
  };
});
