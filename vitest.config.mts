import path from 'node:path';
import react from '@vitejs/plugin-react';
import { coverageConfigDefaults, defineConfig } from 'vitest/config';

const __dirname = path.dirname(new URL(import.meta.url).pathname);

// Web-app tests that sit beside the code they cover, outside apps/web/modules/,
// yet exercise node-side code (the data loaders, the catalog fetch) rather
// than the DOM. The unit project owns them and the dom project drops them, so
// each still runs once, in node. (These are glob patterns: a test under a
// route folder would need its brackets escaped — `[type]` unescaped is a
// character class.)
const colocatedNodeTests = [
  'apps/web/app/list/recently-added/groupByAddedDay.test.ts',
  'apps/web/components/calculators/SuperJuiceCalculator/superJuice.test.ts',
  'apps/web/components/SearchableRecipePage/catalog.test.ts',
  'apps/web/components/search/SearchableList/fuzzySearch.test.ts',
];

export default defineConfig({
  test: {
    root: __dirname,
    globals: true,
    clearMocks: true,
    // vitest doctor's recommendation, measured on this suite: worker threads
    // beat the forks default by ~15% (happy-dom setup and the data-package
    // imports all happen in-process instead of over IPC to child processes).
    // All four pools pass after the vmGlobals.ts fix; vmThreads is ~1.5s
    // faster still but evaluates modules in a vm realm that misses Node
    // globals (see apps/web/testing/vmGlobals.ts), so threads is the default.
    pool: 'threads',
    // Snapshot the data corpus into one temp file before the pool starts, so
    // the globs stub serves it from a single read per worker instead of
    // thousands of small fs reads flooding libuv's 4-thread I/O pool (see
    // apps/web/testing/dataBundle.globalSetup.ts). Runs once per run even
    // with the projects below.
    globalSetup: [path.join(__dirname, 'apps/web/testing/dataBundle.globalSetup.ts')],
    server: {
      deps: {
        // Work around https://github.com/mui/material-ui/issues/48636.
        inline: ['@mui/material'],
      },
    },
    exclude: ['**/node_modules', '**/.worktrees'],
    testTimeout: 10000,
    coverage: {
      provider: 'v8',
      exclude: [
        ...coverageConfigDefaults.exclude,
        'tools/**/*',
        '.yarn/**/*',
        '.next/**/*',
        'out/**/*',
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: [
            'packages/**/*.test.ts',
            'apps/web/modules/**/*.test.ts',
            ...colocatedNodeTests,
          ],
          environment: 'node',
          setupFiles: [path.join(__dirname, 'apps/web/testing/mswSetup.ts')],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          include: ['apps/web/**/*.test.{ts,tsx}'],
          // Node-environment tests of the web app belong to the unit project.
          exclude: [
            '**/node_modules',
            '**/.worktrees',
            'apps/web/modules/**',
            ...colocatedNodeTests,
          ],
          environment: 'happy-dom',
          environmentOptions: {
            happyDOM: { settings: { enableIframePageLoading: false } },
          },
          setupFiles: [
            // Before mswSetup.ts: msw needs BroadcastChannel at import time,
            // which the vm pools' happy-dom realm doesn't expose (vmGlobals.ts).
            path.join(__dirname, 'apps/web/testing/vmGlobals.ts'),
            path.join(__dirname, 'apps/web/testing/mswSetup.ts'),
            path.join(__dirname, 'apps/web/vitest.setup.ts'),
          ],
        },
      },
    ],
  },
  resolve: {
    tsconfigPaths: true,
    alias: [
      // Tests read data JSON through the node:fs fallback (see
      // packages/data/globs.stub.ts): transforming the real import.meta.glob
      // under vitest costs a one-time multi-second pass over the ~4k data
      // files, and Vite's glob semantics differ from Turbopack's anyway.
      {
        find: '../../globs',
        replacement: path.join(__dirname, 'packages/data/globs.stub.ts'),
      },
      // In a git worktree, node_modules is a symlink into the shared
      // checkout, so @cocktails/data would resolve to the shared copy and
      // tests would exercise stale data. Pointing every subpath at this
      // checkout's source keeps one module id per package either way (a
      // node_modules shadow symlink instead creates two ids and breaks
      // vi.mock); in the shared checkout itself this is a no-op.
      ...[
        ['', 'src/index.ts'],
        ['recipes', 'src/modules/recipes.ts'],
        ['categories', 'src/modules/categories.ts'],
        ['taxonomies', 'src/modules/taxonomies.ts'],
        ['styles', 'src/modules/styles.ts'],
        ['ingredients', 'src/modules/ingredients.ts'],
        ['sources', 'src/modules/sources.ts'],
        ['authors', 'src/modules/authors.ts'],
        ['bars', 'src/modules/bars.ts'],
        ['constants', 'src/modules/constants.ts'],
        ['params', 'src/modules/params.ts'],
      ].map(([subpath, target]) => ({
        find: new RegExp(`^@cocktails/data${subpath ? `/${subpath}` : ''}$`),
        replacement: path.join(__dirname, 'packages/data', target),
      })),
    ],
  },
  plugins: [react()],
});
