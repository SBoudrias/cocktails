import type { ReactNode } from 'react';

/**
 * The row of list controls above a list (a grouping toggle): right-aligned,
 * holding the page-edge gutter where the column has none yet.
 */
export default function ListControls({ children }: { children: ReactNode }) {
  return <div className="mx-(--page-inset) flex justify-end">{children}</div>;
}
