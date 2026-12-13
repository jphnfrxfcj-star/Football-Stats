import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/*.test.ts', 'tests/model-v2/*.test.ts'] } });
