import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type {
  CategorizationSystem,
  CategorizationSystemMapping,
  CategorizationSystemNode,
} from '../types/CategorizationSystem.ts';
import { CATEGORIZATION_SYSTEM_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';

/**
 * A categorization system definition file as written: one taxonomy's nodes
 * (e.g. Smuggler's Cove, Minimalist Tiki) in a single file, each node naming
 * its parents inside the system, and the file's own mapping of those nodes
 * into the other systems covering the same spirit.
 */
interface CategorizationSystemFile {
  name: string;
  description?: string;
  covers?: string[];
  mapsTo?: CategorizationSystemMapping;
  nodes: CategorizationSystemNode[];
}

/**
 * Every categorization system definition in the data directory, with its
 * nodes slugified. Adding a system is adding a file: nothing here knows the
 * systems by name.
 */
export const getCategorizationSystems = memo(
  async (): Promise<CategorizationSystem[]> => {
    let files: string[];
    try {
      files = await fs.readdir(CATEGORIZATION_SYSTEM_ROOT);
    } catch {
      return [];
    }

    const systems: CategorizationSystem[] = [];
    for (const file of files) {
      const data = await readJSONFile<CategorizationSystemFile>(
        path.join(CATEGORIZATION_SYSTEM_ROOT, file),
      );
      if (!data) continue;

      systems.push({
        ...data,
        slug: path.basename(file, '.json'),
        nodes: data.nodes.map((node) => ({ ...node, slug: slugify(node.name) })),
      });
    }

    return systems.toSorted((a, b) => a.slug.localeCompare(b.slug));
  },
);
