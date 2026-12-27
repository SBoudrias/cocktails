import type { Category, TaxonomyRef } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { P, match } from 'ts-pattern';
import { CategoryBottlesTrigger } from '#/components/CategoryBottlesDrawer';
import { TreeBranch, TreeBranchRow } from '#/components/TreeBranch';
import { treeBoxClass } from '#/components/TreeBranch/styles';
import { Card } from '#/components/ui/card';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import type { CategoryHierarchyData, CategoryWithCount } from './load';

const pillClass =
  'inline-flex max-w-full min-w-0 items-center gap-1.5 wrap-anywhere rounded-full border border-border bg-primary/14 px-2.5 py-0.5 text-xs text-foreground transition-colors outline-none hover:border-primary/45 hover:bg-primary/26 focus-visible:ring-3 focus-visible:ring-ring/50';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
}

/**
 * An ancestor box on the path down to the current category: a quiet box the
 * next level hangs off on a rail.
 */
function AncestorBox({ category }: { category: Category }) {
  return (
    <Link
      href={getCategoryUrl(category)}
      className={cn(
        treeBoxClass('quiet'),
        'flex items-center gap-2 text-sm wrap-anywhere',
      )}
    >
      <span className="min-w-0 flex-1 wrap-anywhere">{category.name}</span>
      <ChevronRight
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Link>
  );
}

/**
 * One path down from its root: every ancestor a quiet box stepping in one
 * rail generation per level, the deepest ancestor's branch holding `children`
 * — the current category's rows, which hang at the same level as its siblings.
 */
function AncestorChain({
  chain,
  children,
}: {
  /** Root first, parent last. */
  chain: Category[];
  children?: React.ReactNode;
}) {
  const [ancestor, ...rest] = chain;
  if (ancestor === undefined) return children ?? null;

  return (
    <>
      <AncestorBox category={ancestor} />
      {(rest.length > 0 || Boolean(children)) && (
        <TreeBranch label={`${ancestor.name} subcategories`} className="ml-3">
          {rest.length === 0 ? (
            children
          ) : (
            <TreeBranchRow last>
              <AncestorChain chain={rest}>{children}</AncestorChain>
            </TreeBranchRow>
          )}
        </TreeBranch>
      )}
    </>
  );
}

/** One direct subcategory of the current category: a quiet box with its count. */
function ChildBox({
  category,
  bottleCount,
  muted,
}: CategoryWithCount & { muted: boolean }) {
  return (
    <Link
      href={getCategoryUrl(category)}
      className={cn(
        treeBoxClass('quiet'),
        'flex items-center gap-2 text-sm wrap-anywhere',
      )}
    >
      <span
        className={cn(
          'min-w-0 flex-1 wrap-anywhere',
          muted ? 'text-foreground/55' : 'text-foreground',
        )}
      >
        {category.name}
      </span>
      <span
        className={cn(
          'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs tabular-nums',
          muted
            ? 'border-border text-muted-foreground/50'
            : 'border-primary/35 bg-primary/14 font-medium text-(--primary-light)',
        )}
      >
        {bottleCount}
      </span>
      <ChevronRight
        className={cn(
          'size-3.5 shrink-0',
          muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
        )}
        aria-hidden="true"
      />
    </Link>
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
          className="inline-flex max-w-full min-w-0 items-center gap-1 text-xs font-medium wrap-anywhere text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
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
 * Sibling categories folded into one dashed box at the same level as the
 * current category: "N sibling categories" (with the parent named when a
 * multi-parent category has more than one sibling group), linking to where
 * the siblings are listed — the parent category page, or the taxonomy page
 * when the parent is the top-level spirit (whose page is the "Taxonomy
 * systems" cover card, one level deep).
 */
function SiblingBox({
  parent,
  taxonomy,
  siblingCount,
  showParentName,
}: {
  parent: Category;
  /** Set when the parent is the top-level spirit: the siblings are listed on
   * the taxonomy's page, not on the cover card the spirit's page renders. */
  taxonomy?: TaxonomyRef;
  siblingCount: number;
  showParentName: boolean;
}) {
  return (
    <Link
      href={taxonomy ? getTaxonomyUrl(taxonomy) : getCategoryUrl(parent)}
      className="flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/6 px-3 py-2 text-xs wrap-anywhere text-muted-foreground transition-colors outline-none hover:border-primary/65 hover:bg-primary/14 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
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
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);

  /** The current category's box: the hierarchy's anchor, opening the bottle
   * drawer when it holds bottles. */
  const currentBox = (
    <CategoryBottlesTrigger
      name={category.name}
      countLabel={bottlesLabel(bottleCount)}
      interactive={bottleCount > 0}
      className={cn(
        treeBoxClass('current'),
        'flex w-full items-center justify-between gap-2 text-left',
      )}
      interactiveClassName="cursor-pointer hover:border-primary/90 hover:bg-primary/22"
    />
  );

  /** The current category with its direct subcategories hanging off it. */
  const current = (
    <>
      {currentBox}
      {children.length > 0 && (
        <TreeBranch label={`${category.name} subcategories`} className="ml-3">
          {children.map((child, index) => (
            <TreeBranchRow key={child.category.slug} last={index === children.length - 1}>
              <ChildBox
                category={child.category}
                bottleCount={child.bottleCount}
                muted={childrenHaveBottles && child.bottleCount === 0}
              />
            </TreeBranchRow>
          ))}
        </TreeBranch>
      )}
    </>
  );

  const siblingBox = ({
    parent,
    siblingCount,
    taxonomy,
  }: (typeof siblingGroups)[number]) => (
    <SiblingBox
      key={parent.slug}
      parent={parent}
      taxonomy={taxonomy}
      siblingCount={siblingCount}
      showParentName={siblingGroups.length > 1}
    />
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
        {match(chains)
          // No lineage: the current category stands on its own.
          .with([], () => (
            <div className="flex flex-col gap-2">
              {current}
              {siblingGroups.map(siblingBox)}
            </div>
          ))
          // One path down: the ancestors nest to the current category, whose
          // branches hang at its own level.
          .with([P.select()], (chain) => (
            <AncestorChain chain={chain}>
              <TreeBranchRow last={siblingGroups.length === 0}>{current}</TreeBranchRow>
              {siblingGroups.map((group, index) => (
                <TreeBranchRow
                  key={group.parent.slug}
                  last={index === siblingGroups.length - 1}
                >
                  {siblingBox(group)}
                </TreeBranchRow>
              ))}
            </AncestorChain>
          ))
          // Several paths: each one its own rail, the current category below
          // them as there is no single parent to hang it from.
          .otherwise((allChains) => (
            <>
              <ul aria-label="Ancestor categories" className="flex flex-col gap-2.5">
                {allChains.map((chain) => (
                  <li
                    key={chain.map(({ slug }) => slug).join('/')}
                    className="flex flex-col"
                  >
                    <AncestorChain chain={chain} />
                  </li>
                ))}
              </ul>
              <div className="mt-2.5 flex flex-col gap-2">
                {current}
                {siblingGroups.map(siblingBox)}
              </div>
            </>
          ))}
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
 * A category's "you-are-here" hierarchy card: one dedicated retro-future
 * glass `<Card>` visually separating classification from the `.surface`
 * bottle and recipe lists below.
 *
 * On top-level spirit covers (like Rum, Tequila, Mezcal, Gin, Whiskey), this
 * renders as a simple "Taxonomy systems" list of the taxonomies applied to
 * that spirit (no hierarchy tree furniture). On all other categories, it
 * draws the hierarchy in node boxes: the ancestor path nested one hairline
 * rail generation per level down to the highlighted current category box with
 * its bottle count (opening the bottle drawer when populated), every direct
 * subcategory on a rail below it with its bottle-count pill, the sibling
 * categories folded into one dashed box beside the current category, and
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
