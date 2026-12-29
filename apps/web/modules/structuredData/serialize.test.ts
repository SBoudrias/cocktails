import { describe, expect, it } from 'vitest';
import { getWebsiteJsonLd } from '#/modules/structuredData/home';
import { serializeJsonLd } from '#/modules/structuredData/serialize';

describe('serializeJsonLd', () => {
  it('parses back to the document it was given', () => {
    const data = getWebsiteJsonLd();

    expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
  });

  it('escapes a less-than sign so a data string can never close the script element', () => {
    const serialized = serializeJsonLd({ name: '</script><script>alert(1)</script>' });

    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual({
      name: '</script><script>alert(1)</script>',
    });
  });
});
