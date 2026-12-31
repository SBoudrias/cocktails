'use client';

import { useId, type ReactNode } from 'react';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import ListDrawer from '#/components/ListDrawer';
import { List } from '#/components/ui/list';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { leadPreferredTaxonomy } from '#/modules/preferences/preferredTaxonomy';

/** A group's preview on the page: its one-line label and the few rows that
 * fit, with the rest waiting in the drawer. */
export type SubstitutionPreviewGroup = {
  key: string;
  /** The taxonomies the group's rows belong to: the reader's preferred one
   * leads the equivalents. */
  taxonomySlugs: readonly string[];
  header: string;
  rows: ReactNode;
};

/**
 * The large shape's preview and see-all row: the drop-ins when the bottle has
 * sibling bottles — the closest swap, always the group on the page — otherwise
 * the equivalents of the reader's preferred taxonomy, the first mapping
 * without one. The drawer holds every group, its lists ordered the same way.
 */
export default function SubstitutionPreview({
  ingredientName,
  bottleCount,
  drawerDescription,
  dropIn,
  equivalents,
  drawer,
}: {
  /** The bottle the substitutions are for. */
  ingredientName: string;
  /** How many substitutions the see-all row names. */
  bottleCount: number;
  drawerDescription: string;
  /** The drop-in preview, when the bottle has sibling bottles. */
  dropIn?: { header: string; rows: ReactNode };
  /** The equivalents' previews, one per mapped taxonomy. */
  equivalents: SubstitutionPreviewGroup[];
  /** The drawer's full lists. */
  drawer: ReactNode;
}) {
  const headerId = useId();
  const preferred = usePreferredTaxonomy();
  const previewGroup = dropIn ?? leadPreferredTaxonomy(equivalents, preferred)[0];

  if (previewGroup === undefined) return null;

  return (
    <List>
      <li>
        <div role="group" aria-labelledby={headerId}>
          <StickyGroupHeader id={headerId}>
            {previewGroup.header} for {ingredientName}
          </StickyGroupHeader>
          <ul className="surface">
            {previewGroup.rows}
            <li>
              <ListDrawer
                title="Substitutions"
                description={drawerDescription}
                closeLabel="Close substitutions"
                trigger={`See all ${bottleCount} substitutions`}
                triggerClassName="flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                keepContentMounted
              >
                {drawer}
              </ListDrawer>
            </li>
          </ul>
        </div>
      </li>
    </List>
  );
}
