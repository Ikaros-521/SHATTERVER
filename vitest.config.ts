import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Matches the web build's constants so modules that branch on them load in tests.
  define: { __XHS__: 'false', __TOY__: 'false', __WECHAT__: 'false' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Run test files concurrently with worker isolation preserved; frame-budget assertions
    // (`balance.test.ts`) run in their own sequential phase via `package.json`.
    fileParallelism: true,
    maxWorkers: 4,
    testTimeout: 15_000,
  },
});
