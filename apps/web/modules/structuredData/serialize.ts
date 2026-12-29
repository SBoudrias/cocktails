/**
 * A JSON-LD document as the text of its script element. `<` is escaped so a
 * string in the data (a recipe named with a tag in it) can never close the
 * script element early; `\u003c` is the same character to a JSON parser.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replaceAll('<', String.raw`\u003c`);
}
