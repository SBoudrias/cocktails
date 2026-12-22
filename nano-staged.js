export default {
  '*': 'oxfmt --no-error-on-unmatched-pattern',
  'packages/data/data/**/*.json': () => 'yarn check-data',
  '*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': 'oxlint . --fix',
};
