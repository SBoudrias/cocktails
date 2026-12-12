/** The default index-bar domain: numbers first, then the letters A-Z. */
export const ALPHABET = [
  '#',
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
];
