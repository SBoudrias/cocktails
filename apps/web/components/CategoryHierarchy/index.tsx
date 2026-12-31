import type { Category } from '@cocktails/data';
import { cn } from 'cn';
import { BookOpen, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { P, match } from 'ts-pattern';
import { CategoryBottlesTrigger } from '#/components/CategoryBottlesDrawer';
import PreferredTaxonomyMark from '#/components/PreferredTaxonomyMark';
import PreferredTaxonomyOrder from '#/components/PreferredTaxonomyOrder';
import { TreeBranch, TreeBranchRow } from '#/components/TreeBranch';
import { treeBoxClass, treeCountClass } from '#/components/TreeBranch/styles';
import { Card } from '#/components/ui/card';
import { Chip } from '#/components/ui/chip';
import { getCategoryUrl } from '#/modules/url';
import type { CategoryHierarchyData, HierarchyCategory } from './load';
import { AncestorBox, ChildBox } from './TreeRows';

/** "1 bottle", "3 bottles": a bottle count with its unit. */
function bottlesLabel(count: number): string {
  return `${count} ${count === 1 ? 'bottle' : 'bottles'}`;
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
  chain: HierarchyCategory[];
  children?: React.ReactNode;
}) {
  const [ancestor, ...rest] = chain;
  if (ancestor === undefined) return children ?? null;

  return (
    <>
      <AncestorBox
        slug={ancestor.category.slug}
        name={ancestor.category.name}
        taxonomySlugs={ancestor.taxonomySlugs}
      />
      {(rest.length > 0 || Boolean(children)) && (
        <TreeBranch label={`${ancestor.category.name} subcategories`} className="ml-3">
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

/** A row of category chips under a small section label inside the card. */
function PillSection({ label, categories }: { label: string; categories: Category[] }) {
  return (
    <div className="mx-4 border-t py-2.5">
      <div className="mb-1.5 text-xs wrap-anywhere text-muted-foreground">{label}</div>
      <ul className="flex flex-wrap items-center gap-1.5">
        {categories.map((item) => (
          <li key={item.slug} className="max-w-full min-w-0">
            <Chip href={getCategoryUrl(item)}>{item.name}</Chip>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The taxonomies the category belongs to, each a jade link to its own guide
 * on its cover's page, where the taxonomy's tree is drawn — the reader's
 * preferred taxonomy first. */
function TaxonomyLinks({
  taxonomies,
}: {
  taxonomies: CategoryHierarchyData['taxonomies'];
}) {
  if (taxonomies.length === 0) return null;

  return (
    <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      <PreferredTaxonomyOrder
        items={taxonomies.map((taxonomy) => ({
          key: taxonomy.slug,
          taxonomySlugs: [taxonomy.slug],
          content: (
            <Link
              href={getCategoryUrl(taxonomy.cover, { guide: taxonomy })}
              className="inline-flex max-w-full min-w-0 items-center gap-1 text-xs font-medium wrap-anywhere text-(--primary-light) transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 wrap-anywhere">{taxonomy.name}</span>
              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          ),
        }))}
      />
    </span>
  );
}

/**
 * Sibling categories folded into one dashed box at the same level as the
 * current category: "N nearby styles" (with the parent named when a
 * multi-parent category has more than one sibling group), linking to the
 * parent category page, where the siblings are listed — the cover page
 * itself when the parent is the top-level spirit, its tree holding them.
 */
function SiblingBox({
  parent,
  siblingCount,
  showParentName,
}: {
  parent: Category;
  siblingCount: number;
  showParentName: boolean;
}) {
  return (
    <Link
      href={getCategoryUrl(parent)}
      className="flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/6 px-3 py-2 text-xs wrap-anywhere text-muted-foreground transition-colors outline-none hover:border-primary/65 hover:bg-primary/14 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="min-w-0 wrap-anywhere">
        {siblingCount} nearby {siblingCount === 1 ? 'style' : 'styles'}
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

/** Hierarchy tree card for non-cover categories. */
function TreeHierarchyCard({ data }: { data: CategoryHierarchyData }) {
  const {
    category,
    taxonomySlugs,
    bottleCount,
    chains,
    children,
    siblingGroups,
    taxonomies,
    mappings,
  } = data;

  const titleId = useId();
  const childrenHaveBottles = children.some((child) => child.bottleCount > 0);

  /** The current category's box: the hierarchy's anchor, opening the bottle
   * drawer when it holds bottles; bookmarked when the category belongs to the
   * reader's preferred taxonomy. */
  const currentBox = (
    <CategoryBottlesTrigger
      name={category.name}
      mark={<PreferredTaxonomyMark taxonomySlugs={taxonomySlugs} className="ml-1" />}
      countLabel={bottlesLabel(bottleCount)}
      countClassName={cn(
        treeCountClass(bottleCount === 0),
        bottleCount > 0 && 'font-medium text-(--primary-light)',
      )}
      interactive={bottleCount > 0}
      className={cn(
        treeBoxClass('current'),
        'flex w-full items-center justify-between gap-2 text-left',
      )}
      interactiveClassName="cursor-pointer hover:border-primary/90 hover:from-primary/22 hover:to-primary/22"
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
                slug={child.category.slug}
                name={child.category.name}
                taxonomySlugs={child.taxonomySlugs}
                bottleCount={child.bottleCount}
                muted={childrenHaveBottles && child.bottleCount === 0}
              />
            </TreeBranchRow>
          ))}
        </TreeBranch>
      )}
    </>
  );

  const siblingBox = ({ parent, siblingCount }: (typeof siblingGroups)[number]) => (
    <SiblingBox
      key={parent.slug}
      parent={parent}
      siblingCount={siblingCount}
      showParentName={siblingGroups.length > 1}
    />
  );

  return (
    <Card
      role="group"
      aria-labelledby={titleId}
      className="mx-(--page-inset-tight) my-2 py-3"
    >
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
                    key={chain.map(({ category }) => category.slug).join('/')}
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

      <PreferredTaxonomyOrder
        items={mappings.map(({ taxonomy, categories }) => ({
          key: taxonomy.slug,
          taxonomySlugs: [taxonomy.slug],
          content: (
            <PillSection
              label={`${taxonomy.name} ${categories.length === 1 ? 'equivalent' : 'equivalents'}`}
              categories={categories}
            />
          ),
        }))}
      />
    </Card>
  );
}

/**
 * A category's "you-are-here" hierarchy card: one dedicated retro-future
 * glass `<Card>` visually separating classification from the `.surface`
 * bottle and recipe lists below.
 *
 * It draws the hierarchy in node boxes: the ancestor path nested one hairline
 * rail generation per level down to the highlighted current category box with
 * its bottle count (opening the bottle drawer when populated), every direct
 * subcategory on a rail below it with its bottle-count pill, the sibling
 * categories folded into one dashed box beside the current category, and
 * cross-taxonomy equivalent pills. Top-level spirit covers (Rum, Tequila,
 * Mezcal, Gin, Whiskey) draw no card at all: their page draws the taxonomies
 * covering them instead.
 */
export default function CategoryHierarchy({ data }: { data: CategoryHierarchyData }) {
  return <TreeHierarchyCard data={data} />;
}
