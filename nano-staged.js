import { dataFilesGlob } from './packages/data/src/modules/constants.ts';

export default {
  '*': 'oxfmt --no-error-on-unmatched-pattern',
  [dataFilesGlob('packages/data/data/**/*.json')]: () => 'yarn check-data',
  '*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': 'yarn oxlint . --fix',
};
