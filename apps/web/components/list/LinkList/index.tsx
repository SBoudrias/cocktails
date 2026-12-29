import { cn } from 'cn';
import type { LinkProps } from 'next/link';
import Link from 'next/link';
import { useId, useMemo } from 'react';
import { match } from 'ts-pattern';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import { List, ListSubheader } from '#/components/ui/list';
import { groupItems } from '#/modules/lists/groupItems';
import type { ListConfig } from '#/modules/lists/type';
import LinkRowAction from './LinkRowAction';

// The secondary line's metrics: 12px caption, muted teal, 1.35 line
// height.
const secondaryClass = 'text-xs leading-[1.35] text-muted-foreground';

function getRowStyles({ hasHref, muted }: { hasHref: boolean; muted: boolean }) {
  return {
    // A row: 12px vertical padding, 16px sides, the bottom divider (its color
    // from the base reset). The chevron sits absolutely at the right, the row
    // reserving its 48px so text wraps clear of it. group/row carries the
    // press feedback (LinkRowAction's shine sweeps on :active); overflow-clip
    // keeps the band's travel inside the row.
    row: cn(
      'group/row relative flex w-full items-center gap-3 overflow-clip border-b px-4 py-3 text-base transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [a]:hover:bg-muted',
      hasHref && 'pr-12',
    ),
    leading: 'flex shrink-0 items-center min-w-6',
    body: 'flex min-w-0 flex-1 flex-col text-left gap-1',
    primary: cn('min-w-0', muted && 'text-foreground/55'),
    secondary: cn(secondaryClass, muted && 'text-muted-foreground/65'),
    count: cn(
      'shrink-0 tabular-nums',
      muted ? 'text-muted-foreground/50' : 'text-muted-foreground',
    ),
  };
}

type LinkRowProps<RouteType> = {
  href?: LinkProps<RouteType>['href'];
  /** Leading icon (sized by the caller). */
  leading?: React.ReactNode;
  primary: React.ReactNode;
  secondary?: React.ReactNode;
  tertiary?: React.ReactNode;
  /** Muted trailing count — the recipe-count tertiary every list draws. */
  count?: number;
  /** A row holding nothing yet (a category with no bottle in a populated
   * list): its name, count and chevron step back so populated rows lead. */
  muted?: boolean;
};

/**
 * One row: the link (or the static block) with its leading icon, text,
 * count and chevron — everything but the element holding it. LinkListItem
 * wraps it in the <li> of a list; a list that cannot be a <ul> (the
 * virtualized /list/recipes, whose rows virtuoso places in its own
 * positioning wrappers) renders it as the content of its own listitem
 * block.
 */
export function LinkRow<RouteType>({
  href,
  leading,
  primary,
  secondary,
  tertiary,
  count,
  muted = false,
}: LinkRowProps<RouteType>) {
  const styles = getRowStyles({ hasHref: Boolean(href), muted });

  const content = (
    <>
      {leading && <span className={styles.leading}>{leading}</span>}
      <span className={styles.body}>
        <span className={styles.primary}>{primary}</span>
        {secondary && <span className={styles.secondary}>{secondary}</span>}
      </span>
      {tertiary && <span className="shrink-0">{tertiary}</span>}
      {count != null && <span className={styles.count}>{count}</span>}
      {href && <LinkRowAction muted={muted} />}
    </>
  );

  return href ? (
    <Link href={href} className={styles.row}>
      {content}
    </Link>
  ) : (
    <div className={styles.row}>{content}</div>
  );
}

export function LinkListItem<RouteType>(props: LinkRowProps<RouteType>) {
  return (
    <li>
      <LinkRow {...props} />
    </li>
  );
}

/** How a list renders its group headers: pinned under the app bar, or in
 * flow for lists that sit inside their own scroll container. */
export type HeaderMode = 'sticky' | 'flow';

/**
 * One group: its header and its rows on the surface block. A component so
 * each group's header id is its own useId.
 *
 * The list content model, as Lighthouse's list / listitem audits check it:
 * the outer <ul> holds <li> groups only, a group holds its header and its
 * own <ul> of rows, and the rows are <li>s of that list — never an <li> in
 * a div, which no screen reader reports as a list.
 */
function LinkListGroup<const T>({
  header,
  headerCaption,
  headerMode,
  items,
  renderItem,
}: {
  header: string;
  headerCaption?: string;
  headerMode: HeaderMode;
  items: T[];
  renderItem: (item: T) => React.ReactNode;
}) {
  const headerId = useId();

  return (
    // data-header marks the group as an index-bar jump target: the group
    // (not its sticky subheader, which reports its stuck position) is where
    // a jump lands, and scroll-margin-top keeps it clear of the fixed app
    // bar
    <li
      data-header={header || undefined}
      className="my-2 scroll-mt-[calc(var(--app-bar-height)+0.5rem)]"
    >
      <div role="group" aria-labelledby={header ? headerId : undefined}>
        {header &&
          match(headerMode)
            .with('sticky', () => (
              <StickyGroupHeader id={headerId} caption={headerCaption}>
                {header}
              </StickyGroupHeader>
            ))
            .with('flow', () => (
              <ListSubheader caption={headerCaption}>
                <span id={headerId}>{header}</span>
              </ListSubheader>
            ))
            .exhaustive()}
        <ul className="surface">{items.map((item) => renderItem(item))}</ul>
      </div>
    </li>
  );
}

export function LinkList<const T>({
  items,
  renderItem,
  config,
  header = '',
  headerCaption,
  headerMode = 'sticky',
  className,
}: {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  config?: ListConfig<T>;
  header?: string;
  /** A quiet helper line under the header, explaining what the group holds. */
  headerCaption?: string;
  /** How the group headers render; sticky pins them under the app bar. */
  headerMode?: HeaderMode;
  /** Extra classes on the list: the page's own spacing (mt-4, ...). */
  className?: string;
}) {
  const groups = useMemo(() => {
    const groupBy = config?.groupBy ?? (() => header);
    const sortItemBy = config?.sortItemBy ?? (() => 0);
    const sortHeaderBy =
      config?.sortHeaderBy ?? ((a: string, b: string) => a.localeCompare(b));

    return groupItems(items, { groupBy, sortItemBy, sortHeaderBy });
  }, [items, config, header]);

  // An ungrouped list is one unnamed group: its rows block is the list
  // itself, with no group wrapper drawing a second <ul> around it.
  const onlyGroup = groups.length === 1 ? groups[0] : undefined;
  if (onlyGroup?.label === '') {
    return (
      <List className={cn('surface', className)}>
        {onlyGroup.items.map((item) => renderItem(item))}
      </List>
    );
  }

  return (
    <List className={className}>
      {groups.map((group) => (
        <LinkListGroup
          key={group.label}
          header={group.label}
          headerCaption={headerCaption}
          headerMode={headerMode}
          items={group.items}
          renderItem={renderItem}
        />
      ))}
    </List>
  );
}
