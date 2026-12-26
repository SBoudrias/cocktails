import type { Category, TaxonomyRef } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useId } from 'react';
import { CategoryBottlesTrigger } from '#/components/CategoryBottlesDrawer';
import { Card } from '#/components/ui/card';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import type { CategoryHierarchyData, CategoryWithCount } from './load';

const pillClass =
  'inline-flex items-center gap-1.5 rounded-full border border-border bg-primary/14 px-2.5 py-0.5 text-xs text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

const breadcrumbLinkClass =
  'inline-flex min-h-9 min-w-11 items-center justify-center rounded-md border border-border bg-primary/8 px-3 py-1.5 text-[0.8125rem] leading-tight text-muted-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/18 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/** One chain of the ancestor breadcrumb: thumb-sized pill targets with › between them. */
function AncestorTrail({
  chain,
  multiPath,
}: {
  chain: Category[];
  /** Multiple parent paths get a subtle left rail so wrapped lines never blend
   * into the next path. */
  multiPath: boolean;
}) {
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-1.5 gap-y-2',
        multiPath && 'border-l-2 border-primary/30 pl-2.5',
      )}
    >
      {chain.map((ancestor, index) => (
        <Fragment key={ancestor.slug}>
          {index > 0 && (
            <ChevronRight
              className="size-3.5 shrink-0 text-muted-foreground/60"
              aria-hidden="true"
            />
          )}
          <Link href={getCategoryUrl(ancestor)} className={breadcrumbLinkClass}>
            {ancestor.name}
          </Link>
        </Fragment>
      ))}
    </li>
  );
}

/** A row of category pills under a small section label inside the card. */
function PillSection({ label, categories }: { label: string; categories: Category[] }) {
  return (
    <div className="mx-4 border-t py-2.5">
      <div className="mb-1.5 text-xs text-muted-foreground">{label}</div>
      <ul className="flex flex-wrap items-center gap-1.5">
        {categories.map((item) => (
          <li key={item.slug}>
            <Link href={getCategoryUrl(item)} className={pillClass}>
              {item.name}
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
 * Sibling categories integrated directly into the hierarchy at the same level
 * as the selected category: a dashed box reading "N sibling categories" (with
 * the parent named when a multi-parent category has more than one sibling
 * group), linking to the parent category page.
 */
function SiblingBox({
  parent,
  siblingCount,
  showParentName,
  showConnector,
}: {
  parent: Category;
  siblingCount: number;
  showParentName: boolean;
  showConnector: boolean;
}) {
  return (
    <div className="mt-2 flex items-center">
      {showConnector && (
        <span aria-hidden="true" className="h-px w-2.5 shrink-0 bg-primary/35" />
      )}
      <Link
        href={getCategoryUrl(parent)}
        className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/6 px-3 py-2 text-xs text-muted-foreground transition-colors outline-none hover:border-primary/65 hover:bg-primary/14 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0">
          {siblingCount} sibling {siblingCount === 1 ? 'category' : 'categories'}
          {showParentName && (
            <span className="text-muted-foreground/80"> under {parent.name}</span>
          )}
        </span>
        <ChevronRight
          className="size-3.5 shrink-0 text-(--primary-light)"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
}

/**
 * A category's "you-are-here" tree card: one dedicated retro-future glass
 * `<Card>` visually separating classification from the `.surface` bottle and
 * recipe lists below.
 *
 * Inside: the header bar with the taxonomy link(s), tappable ancestor
 * breadcrumb trail(s) from the root, the highlighted `●` current category with
 * its bottle count (opening the bottle drawer when populated), either the
 * taxonomy systems covering this spirit (on top-level covers like Rum) or
 * every direct subcategory inline on a hairline stem with bottle-count pills,
 * sibling box(es) at the same level as the current category linking to the
 * parent, and cross-taxonomy equivalent pills.
 */
export default function CategoryHierarchy({ data }: { data: CategoryHierarchyData }) {
  const {
    category,
    bottleCount,
    chains,
    children,
    coveringTaxonomies,
    siblingGroups,
    taxonomies,
    mappings,
  } = data;

  const hasAncestors = chains.length > 0;
  const coveringSlugs = new Set(coveringTaxonomies.map(({ slug }) => slug));
  const headerTaxonomies = taxonomies.filter(({ slug }) => !coveringSlugs.has(slug));
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);
  const titleId = useId();

  const activeBoxClass =
    'flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-primary/70 bg-primary/14 px-3 py-2 text-left';

  const activeBoxContent = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-(--primary-light)"
        />
        <span className="min-w-0 text-sm font-semibold text-foreground">
          {category.name}
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-(--primary-light) tabular-nums">
        {bottlesLabel(bottleCount)}
        {bottleCount > 0 && (
          <ChevronDown className="size-3.5 opacity-80" aria-hidden="true" />
        )}
      </span>
    </>
  );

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

  return (
    <Card m={1} role="group" aria-labelledby={titleId} className="py-3">
      <div className="mx-4 flex flex-wrap items-center justify-between gap-2 gap-y-1 border-b py-2.5">
        <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
          <span id={titleId}>Hierarchy</span>
          {chains.length > 1 && (
            <span className="text-muted-foreground/75"> · {chains.length} paths</span>
          )}
        </span>
        <TaxonomyLinks taxonomies={headerTaxonomies} />
      </div>

      <div className="px-4 py-3">
        {hasAncestors && (
          <ul
            aria-label="Ancestor categories"
            className={cn('flex flex-col', chains.length > 1 ? 'gap-2.5' : 'gap-2')}
          >
            {chains.map((chain) => (
              <AncestorTrail
                key={chain.map((ancestor) => ancestor.slug).join('/')}
                chain={chain}
                multiPath={chains.length > 1}
              />
            ))}
          </ul>
        )}

        <div
          className={cn(
            'flex flex-col',
            hasAncestors && 'ml-2 border-l border-primary/35 pt-2.5',
          )}
        >
          <div className="flex items-center">
            {hasAncestors && (
              <span aria-hidden="true" className="h-px w-2.5 shrink-0 bg-primary/45" />
            )}
            {bottleCount > 0 ? (
              <CategoryBottlesTrigger
                className={cn(
                  activeBoxClass,
                  'cursor-pointer transition-colors outline-none hover:border-primary/90 hover:bg-primary/22 focus-visible:ring-3 focus-visible:ring-ring/50',
                )}
              >
                {activeBoxContent}
              </CategoryBottlesTrigger>
            ) : (
              <div className={activeBoxClass}>{activeBoxContent}</div>
            )}
          </div>

          {coveringTaxonomies.length > 0 && (
            <ul
              aria-label="Taxonomy systems"
              className={cn(
                'border-l border-primary/35 pt-1',
                hasAncestors ? 'ml-5' : 'ml-3',
              )}
            >
              {coveringTaxonomies.map((taxonomy) => (
                <li key={taxonomy.slug} className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="h-px w-2.5 shrink-0 bg-primary/35"
                  />
                  <Link
                    href={getTaxonomyUrl(taxonomy)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-2 text-sm text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <BookOpen
                      className="size-3.5 shrink-0 text-(--primary-light)"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">{taxonomy.name}</span>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {coveringTaxonomies.length === 0 && children.length > 0 && (
            <ul
              aria-label="Direct subcategories"
              className={cn(
                'border-l border-primary/35 pt-1',
                hasAncestors ? 'ml-5' : 'ml-3',
              )}
            >
              {children.map(renderTreeChild)}
            </ul>
          )}

          {siblingGroups.map(({ parent, siblingCount }) => (
            <SiblingBox
              key={parent.slug}
              parent={parent}
              siblingCount={siblingCount}
              showParentName={siblingGroups.length > 1}
              showConnector={hasAncestors}
            />
          ))}
        </div>
      </div>

      {mappings.map(({ taxonomy, categories }) => (
        <PillSection
          key={taxonomy.slug}
          label={`${taxonomy.name} ${categories.length === 1 ? 'equivalent' : 'equivalents'}`}
          categories={categories}
        />
      ))}
    </Card>
  );
}
