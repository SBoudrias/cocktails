import type { Category, TaxonomyRef } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { match } from 'ts-pattern';
import { CategoryBottlesTrigger } from '#/components/CategoryBottlesDrawer';
import { Card } from '#/components/ui/card';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import type { CategoryHierarchyData, CategoryWithCount } from './load';

const pillClass =
  'inline-flex max-w-full min-w-0 items-center gap-1.5 wrap-anywhere rounded-full border border-border bg-primary/14 px-2.5 py-0.5 text-xs text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

const breadcrumbLinkClass =
  'inline-flex min-h-9 min-w-11 max-w-full items-center justify-center wrap-anywhere rounded-md border border-border bg-primary/8 px-3 py-1.5 text-[0.8125rem] leading-tight text-muted-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/18 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

const hairlineArmClass = 'h-px w-2.5 shrink-0 bg-primary/35';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/**
 * One chain of the ancestor breadcrumb: thumb-sized pill targets with › between
 * them. Each › shares one wrapper with the pill it precedes, so a wrapped line
 * never ends on a stranded chevron.
 */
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
        <span
          key={ancestor.slug}
          className="inline-flex max-w-full min-w-0 items-center gap-1.5"
        >
          {index > 0 && (
            <ChevronRight
              className="size-3.5 shrink-0 text-muted-foreground/60"
              aria-hidden="true"
            />
          )}
          <Link href={getCategoryUrl(ancestor)} className={breadcrumbLinkClass}>
            {ancestor.name}
          </Link>
        </span>
      ))}
    </li>
  );
}

/** A row of category pills under a small section label inside the card. */
function PillSection({ label, categories }: { label: string; categories: Category[] }) {
  return (
    <div className="mx-4 border-t py-2.5">
      <div className="mb-1.5 text-xs wrap-anywhere text-muted-foreground">{label}</div>
      <ul className="flex flex-wrap items-center gap-1.5">
        {categories.map((item) => (
          <li key={item.slug} className="max-w-full min-w-0">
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
    <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      {taxonomies.map((taxonomy) => (
        <Link
          key={taxonomy.slug}
          href={getTaxonomyUrl(taxonomy)}
          className="inline-flex max-w-full min-w-0 items-center gap-1 wrap-anywhere text-xs font-medium text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">{taxonomy.name}</span>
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
 * group), linking to where the siblings are listed — the parent category page,
 * or the taxonomy page when the parent is the top-level spirit (whose page is
 * the "Taxonomy systems" cover card, one level deep).
 */
function SiblingBox({
  parent,
  taxonomy,
  siblingCount,
  showParentName,
  showConnector,
}: {
  parent: Category;
  /** Set when the parent is the top-level spirit: the siblings are listed on
   * the taxonomy's page, not on the cover card the spirit's page renders. */
  taxonomy?: TaxonomyRef;
  siblingCount: number;
  showParentName: boolean;
  showConnector: boolean;
}) {
  return (
    <div className="mt-2 flex items-center">
      {showConnector && <span aria-hidden="true" className={hairlineArmClass} />}
      <Link
        href={taxonomy ? getTaxonomyUrl(taxonomy) : getCategoryUrl(parent)}
        className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 wrap-anywhere rounded-lg border border-dashed border-primary/40 bg-primary/6 px-3 py-2 text-xs text-muted-foreground transition-colors outline-none hover:border-primary/65 hover:bg-primary/14 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0 wrap-anywhere">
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

/** Plain card listing the taxonomy systems covering a top-level spirit. */
function CoverTaxonomyCard({
  coveringTaxonomies,
}: {
  coveringTaxonomies: TaxonomyRef[];
}) {
  const titleId = useId();

  return (
    <Card m={1} role="group" aria-labelledby={titleId} className="py-3">
      <div className="mx-4 border-b py-2.5">
        <span
          id={titleId}
          className="text-xs font-medium tracking-wider text-muted-foreground uppercase"
        >
          Taxonomy systems
        </span>
      </div>
      <ul className="mx-4 divide-y divide-border/60 pt-1">
        {coveringTaxonomies.map((taxonomy) => (
          <li key={taxonomy.slug}>
            <Link
              href={getTaxonomyUrl(taxonomy)}
              className="-mx-2 flex items-center gap-2.5 rounded-md px-2 py-2.5 text-sm text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <BookOpen
                className="size-4 shrink-0 text-(--primary-light)"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 wrap-anywhere">{taxonomy.name}</span>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Hierarchy tree card for non-cover categories. */
function TreeHierarchyCard({
  data,
}: {
  data: Extract<CategoryHierarchyData, { kind: 'tree' }>;
}) {
  const { category, bottleCount, chains, children, siblingGroups, taxonomies, mappings } =
    data;

  const titleId = useId();
  const hasAncestors = chains.length > 0;
  const hasSiblings = siblingGroups.length > 0;
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);

  const sublistClass = 'ml-3 border-l border-primary/35 pt-1';

  const renderTreeChild = ({
    category: child,
    bottleCount: childCount,
  }: CategoryWithCount) => {
    const muted = childrenHaveBottles && childCount === 0;
    return (
      <li key={child.slug} className="relative flex items-start">
        <span aria-hidden="true" className={cn(hairlineArmClass, 'mt-4')} />
        <Link
          href={getCategoryUrl(child)}
          className="flex min-w-0 flex-1 items-center gap-2 wrap-anywhere rounded-md px-1.5 py-2 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              'min-w-0 flex-1 wrap-anywhere',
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
        <TaxonomyLinks taxonomies={taxonomies} />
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
            hasAncestors && 'ml-2 pt-2.5',
            // Keep the outer vertical rail running past the active box and its
            // children only when sibling boxes sit below it; otherwise terminate
            // the ancestor connector in an L-elbow at the active box.
            hasAncestors && hasSiblings && 'border-l border-primary/35',
          )}
        >
          <div
            className={cn(
              'relative flex items-center',
              hasAncestors && !hasSiblings && 'pl-2.5',
            )}
          >
            {hasAncestors &&
              (hasSiblings ? (
                <span aria-hidden="true" className="h-px w-2.5 shrink-0 bg-primary/45" />
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2.5 bottom-1/2 left-0 w-2.5 border-b border-l border-primary/45"
                />
              ))}
            <CategoryBottlesTrigger
              name={category.name}
              countLabel={bottlesLabel(bottleCount)}
              interactive={bottleCount > 0}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-primary/70 bg-primary/14 px-3 py-2 text-left"
              interactiveClassName="cursor-pointer transition-colors outline-none hover:border-primary/90 hover:bg-primary/22 focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>

          {children.length > 0 && (
            <ul aria-label="Direct subcategories" className={sublistClass}>
              {children.map(renderTreeChild)}
            </ul>
          )}

          {siblingGroups.map(({ parent, siblingCount, taxonomy }) => (
            <SiblingBox
              key={parent.slug}
              parent={parent}
              taxonomy={taxonomy}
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

/**
 * A category's "you-are-here" tree card: one dedicated retro-future glass
 * `<Card>` visually separating classification from the `.surface` bottle and
 * recipe lists below.
 *
 * On top-level spirit covers (like Rum, Tequila, Mezcal, Gin, Whiskey), this
 * renders as a simple "Taxonomy systems" list of the taxonomies applied to
 * that spirit (no hierarchy tree furniture). On all other categories, it shows
 * the header bar with taxonomy link(s), tappable ancestor breadcrumb trail(s),
 * the highlighted `●` current category with its bottle count (opening the
 * bottle drawer when populated), every direct subcategory inline on a hairline
 * stem with bottle-count pills, sibling box(es) linking to the parent, and
 * cross-taxonomy equivalent pills.
 */
export default function CategoryHierarchy({ data }: { data: CategoryHierarchyData }) {
  return match(data)
    .with({ kind: 'cover' }, ({ coveringTaxonomies }) => (
      <CoverTaxonomyCard coveringTaxonomies={coveringTaxonomies} />
    ))
    .with({ kind: 'tree' }, (treeData) => <TreeHierarchyCard data={treeData} />)
    .exhaustive();
}
