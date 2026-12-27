import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import dataPackage from '../../package.json' with { type: 'json' };
import { DATA_FILE_EXTENSIONS, dataFilesGlob, isDataFileName } from './constants.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../../..');
const readRepoFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

describe('DATA_FILE_EXTENSIONS', () => {
  it('is .json plus the content mapper extension of each schema', () => {
    expect(DATA_FILE_EXTENSIONS).toEqual([
      '.json',
      ...dataPackage.typescript.contentMapper.extensions,
    ]);
  });
});

describe('dataFilesGlob', () => {
  it('widens a .json glob to every data file extension', () => {
    expect(dataFilesGlob('data/recipes/**/*.json')).toBe(
      'data/recipes/**/*{.json,.podcast}',
    );
  });

  it('leaves a pattern that does not end in .json alone', () => {
    expect(dataFilesGlob('data/recipes/**')).toBe('data/recipes/**');
  });
});

describe('isDataFileName', () => {
  it('accepts every data extension', () => {
    expect(isDataFileName('_source.json')).toBe(true);
    expect(isDataFileName('data/recipes/podcast/_source.podcast')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isDataFileName('data/recipes/_source.txt')).toBe(false);
    expect(isDataFileName('data/recipes/_source')).toBe(false);
  });
});

describe('content mapper extension wiring', () => {
  it('names every extension in the files that cannot import the list', () => {
    for (const extension of dataPackage.typescript.contentMapper.extensions) {
      const fileName = `*${extension}`;

      expect(readRepoFile('.gitattributes')).toMatch(
        new RegExp(`^\\${fileName}\\s+linguist-language=JSON$`, 'm'),
      );

      const associations: Record<string, string> = JSON.parse(
        readRepoFile('.vscode/settings.json'),
      )['files.associations'];
      expect(associations[fileName]).toBe('json');

      const zed = JSON.parse(readRepoFile('.zed/settings.json'));
      expect(zed.file_types.JSON).toContain(fileName);

      const oxfmtConfig = JSON.parse(readRepoFile('.oxfmtrc.json'));
      expect(oxfmtConfig.associations).toContainEqual(
        expect.objectContaining({
          language: 'json',
          files: expect.arrayContaining([`**/${fileName}`]),
        }),
      );

      for (const tsconfig of ['packages/data/tsconfig.json', 'apps/web/tsconfig.json']) {
        const { contentMappers } = JSON.parse(readRepoFile(tsconfig));
        expect(
          contentMappers.some((mapper: { extensions: string[] }) =>
            mapper.extensions.includes(extension),
          ),
        ).toBe(true);
      }
    }
  });
});
