'use client';

import { Fragment, type ReactNode } from 'react';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';
import { leadPreferredTaxonomy } from '#/modules/preferences/preferredTaxonomy';

export type PreferredTaxonomyItem = {
  /** What keeps the item itself across a reorder. */
  key: string;
  /** The taxonomies the item belongs to: one of them the reader's preferred
   * puts the item first. */
  taxonomySlugs: readonly string[];
  content: ReactNode;
};

/**
 * A page's items with the reader's preferred taxonomy's leading: the content
 * is built by the page and stays opaque here (an equivalents list, a
 * taxonomy's guide link), so switching the preference reorders the items
 * without re-rendering the server blocks they hold. With no preference, the
 * page order is used as given.
 */
export default function PreferredTaxonomyOrder({
  items,
}: {
  items: PreferredTaxonomyItem[];
}) {
  const preferred = usePreferredTaxonomy();

  return (
    <>
      {leadPreferredTaxonomy(items, preferred).map((item) => (
        <Fragment key={item.key}>{item.content}</Fragment>
      ))}
    </>
  );
}
