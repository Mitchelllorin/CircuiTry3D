import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      // By default (all: false) only files actually imported during tests are
      // measured, which is exactly the business-logic layer that has tests.
      // Thresholds lock in the quality of that layer.
      // Floor set just under what was measured on main, 2026-12-23. Raise it as coverage grows:
      //   statements 54.72 | branches 52.37 | functions 61.63 | lines 56.20
      thresholds: {
        statements: 54,
        branches: 52,
        functions: 61,
        lines: 56,
      },
    },
  },
});
