import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { schemaFileNameOf, transformDataFile } from './transform.ts';

const podcastPath = path.join(
  import.meta.dirname,
  '../data/recipes/podcast/cocktail-college/_source.podcast',
);

const podcastFile = (data: Record<string, unknown>): string =>
  JSON.stringify(data, null, 2);

const validPodcast = {
  $schema: '../../../../schemas/podcast.schema.json',
  name: 'Cocktail College',
  link: 'https://vinepair.com/cocktail-college/',
  description: 'A weekly deep-dive into classic cocktails.',
};

describe('schemaFileNameOf', () => {
  it('maps a data file extension to the schema it stands for', () => {
    expect(schemaFileNameOf('_source.podcast')).toBe('podcast.schema.json');
    expect(schemaFileNameOf('iron-ranger.recipe')).toBe('recipe.schema.json');
  });

  it('refuses a file with no data extension', () => {
    expect(() => schemaFileNameOf('data')).toThrow(
      'data has no data file extension: expected .<schema>, e.g. .podcast',
    );
  });
});

describe('transformDataFile', () => {
  it('types a valid data file from its schema and reports nothing', () => {
    const result = transformDataFile(podcastPath, podcastFile(validPodcast));

    expect(result.diagnostics).toEqual([]);
    expect(result.text).toMatchInlineSnapshot(`
      "export type Podcast = {
        $schema?: string;
        name: string;
        link: string;
        description: string;
      };
      const data: Podcast = {
        "$schema": "../../../../schemas/podcast.schema.json",
        "name": "Cocktail College",
        "link": "https://vinepair.com/cocktail-college/",
        "description": "A weekly deep-dive into classic cocktails."
      };
      export default data;
      "
    `);
  });

  it('maps the copied JSON one-to-one onto the file', () => {
    const content = podcastFile(validPodcast);
    const result = transformDataFile(podcastPath, content);

    const [mapping] = result.mappings;
    expect(mapping?.[1]).toBe(content.length);
    expect(
      result.text.slice(mapping?.[0], (mapping?.[0] ?? 0) + (mapping?.[1] ?? 0)),
    ).toBe(content);
  });

  it('reports an extra property at the key it was written on', () => {
    const content = podcastFile({ ...validPodcast, episodes: 12 });
    const result = transformDataFile(podcastPath, content);

    const [diagnostic] = result.diagnostics;
    expect(diagnostic?.messageText).toBe('/: must NOT have additional properties');
    expect(diagnostic?.code).toBe(9001);
    expect(
      content.slice(
        diagnostic?.start,
        (diagnostic?.start ?? 0) + (diagnostic?.length ?? 0),
      ),
    ).toBe('"episodes"');
  });

  it('reports a missing required property at the object that lacks it', () => {
    const content = podcastFile({
      $schema: validPodcast.$schema,
      name: 'Cocktail College',
    });
    const result = transformDataFile(podcastPath, content);

    expect(result.diagnostics.map((diagnostic) => diagnostic.messageText)).toEqual([
      "/: must have required property 'link'",
      "/: must have required property 'description'",
    ]);
    const [diagnostic] = result.diagnostics;
    expect(
      content.slice(
        diagnostic?.start,
        (diagnostic?.start ?? 0) + (diagnostic?.length ?? 0),
      ),
    ).toBe(
      '{\n  "$schema": "../../../../schemas/podcast.schema.json",\n  "name": "Cocktail College"\n}',
    );
  });

  it('reports unparsable JSON as a syntax diagnostic', () => {
    const result = transformDataFile(podcastPath, '{ "name": }');

    expect(result.diagnostics).toMatchObject([{ code: 9002 }]);
    expect(result.diagnostics[0]?.messageText).toMatch(/^Invalid JSON: /);
  });

  it('reports a $schema that is not the one the extension stands for', () => {
    const content = podcastFile({
      ...validPodcast,
      $schema: '../../../../schemas/book.schema.json',
    });
    const result = transformDataFile(podcastPath, content);

    expect(result.diagnostics).toMatchObject([
      {
        code: 9003,
        messageText:
          '$schema points at book.schema.json, but a .podcast file is checked against podcast.schema.json',
      },
    ]);
  });

  it('reports a file with no $schema', () => {
    const { $schema: _schema, ...withoutSchema } = validPodcast;
    const result = transformDataFile(podcastPath, podcastFile(withoutSchema));

    expect(result.diagnostics).toMatchObject([
      {
        code: 9003,
        messageText: 'No $schema: a .podcast file is checked against podcast.schema.json',
      },
    ]);
  });
});
