'use client';

import {
  createDrawerController,
  type DrawerController,
  DrawerTrigger,
} from '@ui-sdk/react/drawer';
import { createContext, type ReactNode, use, useState } from 'react';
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
 * External trigger wired to the category's bottle drawer controller. Falls
 * back to a plain container when rendered outside the provider.
 */
export function CategoryBottlesTrigger({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const controller = use(CategoryBottlesDrawerContext);
  if (controller === undefined) {
    return <div className={className}>{children}</div>;
  }

  return (
    <DrawerTrigger controller={controller} className={className}>
      {children}
    </DrawerTrigger>
  );
}

/**
 * Connects `ListDrawer` to the shared category bottle drawer controller when
 * mounted inside `CategoryBottlesDrawerProvider`.
 */
export function CategoryBottlesSheet({
  title,
  description,
  trigger,
  triggerClassName,
  keepContentMounted = false,
  children,
}: {
  title: string;
  description: string;
  trigger?: ReactNode;
  triggerClassName?: string;
  keepContentMounted?: boolean;
  children: ReactNode;
}) {
  const controller = use(CategoryBottlesDrawerContext);
  return (
    <ListDrawer
      controller={controller}
      title={title}
      description={description}
      trigger={trigger}
      triggerClassName={triggerClassName}
      keepContentMounted={keepContentMounted}
    >
      {children}
    </ListDrawer>
  );
}
