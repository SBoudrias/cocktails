import type { Category, TaxonomyRef } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useId } from 'react';
import { LinkListItem } from '#/components/list/LinkList';
import ListDrawer from '#/components/ListDrawer';
import { Card } from '#/components/ui/card';
import { List, ListSubheader } from '#/components/ui/list';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import {
  type CategoryHierarchyData,
  type CategoryWithCount,
  SIBLING_CHIP_LIMIT,
} from './load';

/** How many direct subcategories the card lists before the see-all row:
 * the most populated ones lead, the drawer holds the rest. */
const CHILD_PREVIEW_COUNT = 5;

const pillClass =
  'inline-flex items-center gap-1.5 rounded-full border border-border bg-primary/14 px-2.5 py-0.5 text-xs text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/** One chain of the ancestor trail: each ancestor a link, › between them. */
function AncestorTrail({ chain }: { chain: Category[] }) {
  return (
    <li className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {chain.map((ancestor, index) => (
        <Fragment key={ancestor.slug}>
          {index > 0 && (
            <ChevronRight
              className="size-3 shrink-0 text-muted-foreground/60"
              aria-hidden="true"
            />
          )}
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

/** A row of category pills under a small section label inside the card. */
function PillSection({
  label,
  items,
  showCounts = false,
}: {
  label: string;
  items: CategoryWithCount[];
  showCounts?: boolean;
}) {
  return (
    <div className="mx-4 border-t py-2.5">
      <div className="mb-1.5 text-xs text-muted-foreground">{label}</div>
      <ul className="flex flex-wrap items-center gap-1.5">
        {items.map(({ category: item, bottleCount }) => (
          <li key={item.slug}>
            <Link href={getCategoryUrl(item)} className={pillClass}>
              <span>{item.name}</span>
              {showCounts && bottleCount > 0 && (
                <span className="font-medium text-(--primary-light) tabular-nums">
                  {bottleCount}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The taxonomies the category belongs to, each a jade link to its page. */
function TaxonomyLinks({ taxonomies }: { taxonomies: TaxonomyRef[] }) {
  if (taxonomies.length === 0) return null;

  return (
    <span className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1">
      {taxonomies.map((taxonomy) => (
        <Link
          key={taxonomy.slug}
          href={getTaxonomyUrl(taxonomy)}
          className="inline-flex items-center gap-1 text-xs font-medium text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
          {taxonomy.name}
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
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
    <div className="mx-4 border-t">
      <Link
        href={getCategoryUrl(parent)}
        className="flex w-full items-center justify-between gap-2 py-2.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0">
          {siblingCount} sibling {siblingCount === 1 ? 'category' : 'categories'} under{' '}
          {parent.name}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-(--primary-light)">
          Browse
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </span>
      </Link>
    </div>
  );
}

/** Singular or plural sibling-group heading for a single parent. */
function parentSiblingsLabel(parent: Category, count: number): string {
  return `${count === 1 ? 'Sibling' : 'Siblings'} under ${parent.name}`;
}

/**
 * A category's "you-are-here" tree card: one dedicated retro-future glass
 * `<Card>` visually separating classification from the `.surface` bottle and
 * recipe lists below.
 *
 * Inside: the header bar with the taxonomy link(s), stacked ancestor trail(s)
 * from the root, the highlighted `●` current category with its bottle count,
 * direct subcategories hanging off a hairline stem with bottle-count pills
 * (capped at 5 + a ListDrawer holding the full list), cross-taxonomy
 * equivalent pills, and siblings.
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
  const sheetId = `${titleId}-sheet`;

  const renderTreeChild = ({
    category: child,
    bottleCount: childCount,
  }: CategoryWithCount) => {
    const muted = childrenHaveBottles && childCount === 0;
    return (
      <li key={child.slug} className="relative flex items-center">
        <span aria-hidden="true" className="h-px w-2.5 shrink-0 bg-primary/35" />
        <Link
          href={getCategoryUrl(child)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-2 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              'min-w-0 flex-1',
              muted ? 'text-foreground/55' : 'text-foreground',
            )}
          >
            {child.name}
          </span>
          <span
            className={cn(
              'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs tabular-nums',
              muted
                ? 'border-border text-muted-foreground/50'
                : 'border-primary/35 bg-primary/14 font-medium text-(--primary-light)',
            )}
          >
            {childCount}
          </span>
          <ChevronRight
            className={cn(
              'size-3.5 shrink-0',
              muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
            )}
            aria-hidden="true"
          />
        </Link>
      </li>
    );
  };

  const renderDrawerChild = ({
    category: child,
    bottleCount: childCount,
  }: CategoryWithCount) => {
    const muted = childrenHaveBottles && childCount === 0;
    return (
      <LinkListItem
        key={child.slug}
        href={getCategoryUrl(child)}
        primary={child.name}
        secondary={
          child.description && <span className="line-clamp-1">{child.description}</span>
        }
        count={childCount}
        muted={muted}
      />
    );
  };

  // Small families stay tappable as pills; a parent group over the limit
  // gets a quiet browse row to the parent instead.
  const siblingsFitAsChips = siblingGroups.every(
    ({ siblings: groupSiblings }) => groupSiblings.length <= SIBLING_CHIP_LIMIT,
  );

  return (
    <Card m={1} role="group" aria-labelledby={titleId} className="py-3">
      <div className="mx-4 flex flex-wrap items-center justify-between gap-2 gap-y-1 border-b py-2.5">
        <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          <span id={titleId}>Hierarchy</span>
          {chains.length > 1 && (
            <span className="text-muted-foreground/75"> · {chains.length} paths</span>
          )}
        </span>
        <TaxonomyLinks taxonomies={taxonomies} />
      </div>

      <div className="px-4 py-3">
        {chains.length > 0 && (
          <ul aria-label="Ancestor categories" className="mb-2 flex flex-col gap-1">
            {chains.map((chain) => (
              <AncestorTrail
                key={chain.map((ancestor) => ancestor.slug).join('/')}
                chain={chain}
              />
            ))}
          </ul>
        )}

        <div
          className={cn(
            'flex items-center justify-between gap-2 rounded-lg border border-primary/70 bg-primary/14 px-3 py-2',
            chains.length > 0 && 'ml-2',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-(--primary-light)"
            />
            <span className="min-w-0 text-sm font-semibold text-foreground">
              {category.name}
            </span>
          </span>
          <span className="shrink-0 text-xs font-medium text-(--primary-light) tabular-nums">
            {bottlesLabel(bottleCount)}
          </span>
        </div>

        {previewChildren.length > 0 && (
          <ul
            aria-label="Direct subcategories"
            className={cn(
              'border-l border-primary/35 pt-1',
              chains.length > 0 ? 'ml-5' : 'ml-3',
            )}
          >
            {previewChildren.map(renderTreeChild)}
          </ul>
        )}
      </div>

      {children.length > CHILD_PREVIEW_COUNT && (
        <div className="mx-4 border-t">
          <ListDrawer
            title={`${category.name} subcategories`}
            description={`Every direct subcategory of ${category.name}, with the bottles each classifies.`}
            keepContentMounted
            trigger={`See all ${children.length} direct subcategories`}
            triggerClassName="flex w-full items-center justify-center gap-1 py-2.5 text-xs font-medium text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <List>
              <li>
                <List role="group" aria-labelledby={sheetId}>
                  <li id={sheetId}>
                    <ListSubheader>Subcategories of {category.name}</ListSubheader>
                  </li>
                  <div className="surface">{children.map(renderDrawerChild)}</div>
                </List>
              </li>
            </List>
          </ListDrawer>
        </div>
      )}

      {mappings.map(({ taxonomy, categories }) => (
        <PillSection
          key={taxonomy.slug}
          label={`Also called in ${taxonomy.name}`}
          items={categories.map((mapped) => ({ category: mapped, bottleCount: 0 }))}
        />
      ))}

      {siblings.length > 0 &&
        (siblingsFitAsChips ? (
          <PillSection
            label={
              siblingGroups.length === 1
                ? parentSiblingsLabel(siblingGroups[0]!.parent, siblings.length)
                : 'Sibling categories'
            }
            items={siblings}
            showCounts
          />
        ) : (
          siblingGroups.map(({ parent, siblings: groupSiblings }) =>
            groupSiblings.length <= SIBLING_CHIP_LIMIT ? (
              <PillSection
                key={parent.slug}
                label={parentSiblingsLabel(parent, groupSiblings.length)}
                items={groupSiblings.toSorted((a, b) =>
                  a.category.name.localeCompare(b.category.name),
                )}
                showCounts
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
    </Card>
  );
}
