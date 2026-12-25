import type { Category, TaxonomyRef } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronRight, CornerDownRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import ListDrawer from '#/components/ListDrawer';
import { List, ListSubheader } from '#/components/ui/list';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import type { CategoryHierarchyData } from './load';

/** How many direct subcategories the block lists before the see-all row:
 * the most populated ones lead, the drawer holds the rest. */
const CHILD_PREVIEW_COUNT = 5;

/** How many siblings of one parent still show as chips inside the block; a
 * broader family gets a quiet row to the parent instead. */
const SIBLING_CHIP_LIMIT = 4;

const chipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 text-[0.8125rem] text-foreground hover:bg-primary/30';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/** One chain of the ancestor trail: each ancestor a link, › between them. */
function AncestorTrail({ chain }: { chain: Category[] }) {
  return (
    <li className="flex flex-wrap items-center gap-1 border-b px-4 py-3 text-sm text-muted-foreground">
      {chain.map((ancestor, index) => (
        <Fragment key={ancestor.slug}>
          {index > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
          <Link
            href={getCategoryUrl(ancestor)}
            className="transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {ancestor.name}
          </Link>
        </Fragment>
      ))}
    </li>
  );
}

/** A row of category chips under a small section label. */
function ChipRow({ label, categories }: { label: string; categories: Category[] }) {
  return (
    <li className="border-b px-4 py-3">
      <div className="text-sm text-muted-foreground">{label}</div>
      <ul className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link href={getCategoryUrl(category)} className={chipClass}>
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The taxonomies the category belongs to, each a link to its taxonomy page. */
function TaxonomyLinks({ taxonomies }: { taxonomies: TaxonomyRef[] }) {
  if (taxonomies.length === 0) return null;

  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      {taxonomies.map((taxonomy) => (
        <Link
          key={taxonomy.slug}
          href={getTaxonomyUrl(taxonomy)}
          className="flex items-center gap-0.5 text-muted-foreground hover:text-foreground"
        >
          <BookOpen className="size-3.5" aria-hidden="true" />
          {taxonomy.name}
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      ))}
    </span>
  );
}

/**
 * A broad sibling family: one quiet row per parent, linking the parent's own
 * page (which lists every child, the siblings included) — quieter than the
 * subcategory rows above, since it is a signpost, not a child.
 */
function SiblingGroupRow({
  parent,
  siblingCount,
}: {
  parent: Category;
  siblingCount: number;
}) {
  return (
    <li>
      <Link
        href={getCategoryUrl(parent)}
        className="flex w-full items-center justify-between gap-2 border-b px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {siblingCount} sibling {siblingCount === 1 ? 'category' : 'categories'} under{' '}
        {parent.name}
        <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </li>
  );
}

/**
 * Where a category sits, in the taxonomy page's own list grammar: a sticky
 * "Hierarchy" section over one surface block holding the ancestor trail(s)
 * from the root, the category itself ("you are here"), its direct
 * subcategories with the bottles each classifies, the other taxonomies' names
 * for it and its siblings.
 */
export default function CategoryHierarchy({ data }: { data: CategoryHierarchyData }) {
  const {
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    siblings,
    taxonomies,
    mappings,
  } = data;

  const previewChildren = children.slice(0, CHILD_PREVIEW_COUNT);
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);

  const titleId = useId();
  const headerId = useId();
  const sheetId = `${titleId}-sheet`;

  const renderChild = ({
    category: child,
    bottleCount: childCount,
  }: CategoryHierarchyData['children'][number]) => {
    const muted = childrenHaveBottles && childCount === 0;
    return (
      <LinkListItem
        key={child.slug}
        href={getCategoryUrl(child)}
        leading={
          // A step-in under the you-are-here row: the subcategories hang below
          // the category, the same step-in marker the taxonomy tree uses.
          <CornerDownRight
            className={cn(
              'size-4',
              muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
            )}
            aria-hidden="true"
          />
        }
        primary={child.name}
        secondary={
          child.description && <span className="line-clamp-1">{child.description}</span>
        }
        count={childCount}
        muted={muted}
      />
    );
  };

  // A drawer trigger sits mid-block when more rows follow it: it needs the
  // row divider there, or it fuses into the next section.
  const hasRowsAfterChildren = mappings.length > 0 || siblings.length > 0;
  // Small families stay tappable as chips; a parent group over the limit
  // gets a quiet row to the parent instead.
  const siblingsFitAsChips = siblingGroups.every(
    ({ siblings: groupSiblings }) => groupSiblings.length <= SIBLING_CHIP_LIMIT,
  );

  return (
    <List>
      <li>
        <List role="group" aria-labelledby={titleId}>
          <StickyGroupHeader id={headerId}>
            <span className="flex flex-wrap items-center justify-between gap-2 gap-y-1">
              <span id={titleId}>Hierarchy</span>
              <TaxonomyLinks taxonomies={taxonomies} />
            </span>
          </StickyGroupHeader>
          <div className="surface">
            {chains.map((chain) => (
              <AncestorTrail
                key={chain.map((ancestor) => ancestor.slug).join('/')}
                chain={chain}
              />
            ))}
            <li className="flex w-full items-center gap-2 border-b bg-primary/8 px-4 py-3 text-base">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-primary"
              />
              <span className="min-w-0 flex-1">{category.name}</span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {bottlesLabel(bottleCount)}
              </span>
            </li>
            {previewChildren.map(renderChild)}
            {children.length > CHILD_PREVIEW_COUNT && (
              <li>
                <ListDrawer
                  title={`${category.name} subcategories`}
                  description={`Every direct subcategory of ${category.name}, with the bottles each classifies.`}
                  keepContentMounted
                  trigger={`See all ${children.length} direct subcategories`}
                  triggerClassName={cn(
                    'flex w-full items-center justify-center gap-1 px-4 py-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                    hasRowsAfterChildren && 'border-b',
                  )}
                >
                  <List>
                    <li>
                      <List role="group" aria-labelledby={sheetId}>
                        <li id={sheetId}>
                          <ListSubheader>Subcategories of {category.name}</ListSubheader>
                        </li>
                        <div className="surface">{children.map(renderChild)}</div>
                      </List>
                    </li>
                  </List>
                </ListDrawer>
              </li>
            )}
            {mappings.map(({ taxonomy, categories }) => (
              <ChipRow
                key={taxonomy.slug}
                label={`Also called in ${taxonomy.name}`}
                categories={categories}
              />
            ))}
            {siblings.length > 0 &&
              (siblingsFitAsChips ? (
                <ChipRow
                  label={
                    siblingGroups.length === 1
                      ? `Siblings under ${siblingGroups[0]!.parent.name}`
                      : 'Sibling categories'
                  }
                  categories={siblings}
                />
              ) : (
                siblingGroups.map(({ parent, siblings: groupSiblings }) =>
                  groupSiblings.length <= SIBLING_CHIP_LIMIT ? (
                    <ChipRow
                      key={parent.slug}
                      label={`Siblings under ${parent.name}`}
                      categories={groupSiblings.toSorted((a, b) =>
                        a.name.localeCompare(b.name),
                      )}
                    />
                  ) : (
                    <SiblingGroupRow
                      key={parent.slug}
                      parent={parent}
                      siblingCount={groupSiblings.length}
                    />
                  ),
                )
              ))}
          </div>
        </List>
      </li>
    </List>
  );
}
