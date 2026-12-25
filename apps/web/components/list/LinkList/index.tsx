import { cn } from 'cn';
import type { LinkProps } from 'next/link';
import Link from 'next/link';
import { useId, useMemo } from 'react';
import { match } from 'ts-pattern';
import StickyGroupHeader from '#/components/list/StickyGroupHeader';
import { List, ListSubheader } from '#/components/ui/list';
import type { ListConfig } from '#/modules/lists/type';
import LinkRowAction from './LinkRowAction';

// The secondary line's metrics: 12px caption, muted teal, 1.35 line
// height.
const secondaryClass = 'text-xs leading-[1.35] text-muted-foreground';

export function LinkListItem<RouteType>({
  href,
  leading,
  primary,
  secondary,
  tertiary,
  count,
  muted = false,
  children,
}: {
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
  /** Content nested under the row, e.g. a tree's child list. */
  children?: React.ReactNode;
}) {
  // A row: 12px vertical padding, 16px sides, the bottom divider (its color
  // from the base reset). The chevron sits absolutely at the right, the row
  // reserving its 48px so text wraps clear of it. group/row carries the
  // press feedback (LinkRowAction's shine sweeps on :active); overflow-clip
  // keeps the band's travel inside the row.
  const rowClass = cn(
    'group/row relative flex w-full items-center overflow-clip border-b px-4 py-3 text-base transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [a]:hover:bg-muted',
    href && 'pr-12',
  );

  const content = (
    <>
      {leading && <span className="flex min-w-9 shrink-0 items-center">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span className={cn('min-w-0', muted && 'text-muted-foreground')}>{primary}</span>
        {secondary && <span className={secondaryClass}>{secondary}</span>}
      </span>
      {tertiary && <span className="shrink-0">{tertiary}</span>}
      {count != null && (
        <span
          className={cn(
            'shrink-0',
            muted ? 'text-muted-foreground/60' : 'text-muted-foreground',
          )}
        >
          {count}
        </span>
      )}
      {href && <LinkRowAction muted={muted} />}
    </>
  );

  return (
    <li>
      {href ? (
        <Link href={href} className={rowClass}>
          {content}
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
      {children}
    </li>
  );
}

/** How a list renders its group headers: pinned under the app bar, or in
 * flow for lists that sit inside their own scroll container. */
export type HeaderMode = 'sticky' | 'flow';

/**
 * One group: its header and its rows on the surface block. A component so
 * each group's header id is its own useId.
 */
function LinkListGroup<const T>({
  header,
  headerMode,
  items,
  renderItem,
}: {
  header: string;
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
      className="scroll-mt-[calc(var(--app-bar-height)+0.5rem)]"
    >
      <List role="group" aria-labelledby={header ? headerId : undefined}>
        {header &&
          match(headerMode)
            .with('sticky', () => (
              <StickyGroupHeader id={headerId}>{header}</StickyGroupHeader>
            ))
            .with('flow', () => (
              <li id={headerId}>
                <ListSubheader>{header}</ListSubheader>
              </li>
            ))
            .exhaustive()}
        <div className="surface">{items.map((item) => renderItem(item))}</div>
      </List>
    </li>
  );
}

export function LinkList<const T>({
  items,
  renderItem,
  config,
  header = '',
  headerMode = 'sticky',
}: {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  config?: ListConfig<T>;
  header?: string;
  /** How the group headers render; sticky pins them under the app bar. */
  headerMode?: HeaderMode;
}) {
  const groups = useMemo(() => {
    const groupBy = config?.groupBy ?? (() => header);
    const sortItemBy = config?.sortItemBy ?? (() => 0);
    const sortHeaderBy =
      config?.sortHeaderBy ?? ((a: string, b: string) => a.localeCompare(b));

    const groupedItems = Object.groupBy(items, groupBy);

    return (
      Object.entries(groupedItems)
        // Sort items within each group
        .map(([header, items = []]): [string, T[]] => [
          header,
          items.toSorted(sortItemBy),
        ])
        // Sort the groups by their headers
        .toSorted(([a], [b]) => sortHeaderBy(a, b))
    );
  }, [items, config, header]);

  return (
    <List>
      {groups.map(([header, groupItems]) => (
        <LinkListGroup
          key={header}
          header={header}
          headerMode={headerMode}
          items={groupItems}
          renderItem={renderItem}
        />
      ))}
    </List>
  );
}
