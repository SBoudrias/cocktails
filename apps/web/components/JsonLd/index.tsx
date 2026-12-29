import { serializeJsonLd } from '#/modules/structuredData/serialize';

/**
 * A structured-data document emitted as the page's `application/ld+json`
 * script element. Search engines read the JSON text, so it is rendered as the
 * element's raw content rather than as React children.
 */
export default function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
