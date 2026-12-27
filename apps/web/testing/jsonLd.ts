/**
 * The structured-data documents a rendered page emitted, parsed back from its
 * `application/ld+json` script elements. A script element carries no ARIA
 * role, so the rendered DOM is queried directly rather than by role.
 */
export function getJsonLdDocuments(): Record<string, unknown>[] {
  return [...document.querySelectorAll('script[type="application/ld+json"]')].map(
    (script): Record<string, unknown> => JSON.parse(script.textContent ?? ''),
  );
}

/** The one emitted document of a schema.org type (`Recipe`, `BreadcrumbList`…). */
export function getJsonLdDocument(type: string): Record<string, unknown> {
  const document_ = getJsonLdDocuments().find((doc) => doc['@type'] === type);

  if (document_ == null) {
    throw new Error(`no application/ld+json document of @type ${type}`);
  }

  return document_;
}
