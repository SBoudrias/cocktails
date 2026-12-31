'use client';

import {
  createDrawerController,
  type DrawerController,
  DrawerTrigger,
} from '@ui-sdk/react/drawer';
import { cn } from 'cn';
import { ChevronDown } from 'lucide-react';
import { type ComponentProps, createContext, type ReactNode, use, useState } from 'react';
import ListDrawer from '#/components/ListDrawer';

const CategoryBottlesDrawerContext = createContext<DrawerController | undefined>(
  undefined,
);

/**
 * Shares one ui-sdk drawer controller between the hierarchy card's active
 * category row and the member bottles sheet below, so tapping either opens
 * the same bottle drawer without duplicating the sheet in the DOM.
 */
export function CategoryBottlesDrawerProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() => createDrawerController());
  return (
    <CategoryBottlesDrawerContext value={controller}>
      {children}
    </CategoryBottlesDrawerContext>
  );
}

/**
 * Active category box wired to the category's bottle drawer controller. Falls
 * back to a non-interactive container (no hover chrome, no chevron) when
 * rendered outside the provider or when the category holds zero bottles.
 */
export function CategoryBottlesTrigger({
  name,
  mark,
  countLabel,
  countClassName,
  interactive,
  className,
  interactiveClassName,
}: {
  name: string;
  /** A glyph trailing the name — the preferred taxonomy's bookmark when the
   * category belongs to the reader's taxonomy. */
  mark?: ReactNode;
  /** The count's label ("3 bottles"). */
  countLabel: string;
  /** The hierarchy's count text recipe, so the active box's count matches the
   * count every other hierarchy box draws. */
  countClassName: string;
  interactive: boolean;
  className: string;
  interactiveClassName: string;
}) {
  const controller = use(CategoryBottlesDrawerContext);
  const canOpen = interactive && controller !== undefined;

  const content = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-(--primary-light)"
        />
        <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere whitespace-normal text-foreground">
          {name}
          {mark}
        </span>
      </span>
      <span
        className={cn(
          'inline-flex items-center gap-1 text-xs whitespace-nowrap',
          countClassName,
        )}
      >
        {countLabel}
        {canOpen && <ChevronDown className="size-3.5 opacity-80" aria-hidden="true" />}
      </span>
    </>
  );

  if (!canOpen) {
    return <div className={className}>{content}</div>;
  }

  return (
    <DrawerTrigger
      controller={controller}
      // ui-sdk's trigger rule pins a 32px height; a wrapped category name
      // needs the box to grow with its text instead of spilling out of it.
      className={cn(className, 'h-auto whitespace-normal', interactiveClassName)}
    >
      {content}
    </DrawerTrigger>
  );
}

/**
 * Connects `ListDrawer` to the shared category bottle drawer controller when
 * mounted inside `CategoryBottlesDrawerProvider`.
 */
export function CategoryBottlesSheet(
  props: Omit<ComponentProps<typeof ListDrawer>, 'controller'>,
) {
  const controller = use(CategoryBottlesDrawerContext);
  return <ListDrawer {...props} controller={controller} />;
}
