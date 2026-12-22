export default {
  '*': 'oxfmt --no-error-on-unmatched-pattern',
  'packages/data/data/**/*{.json,.podcast}': () => 'yarn check-data',
  '*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': 'yarn oxlint . --fix',
};
