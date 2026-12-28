import { screen, within } from '@testing-library/react';

/**
 * The page's list as a reader hears it, top to bottom: each group heading (as
 * it stands in the markup) and each row's name, the rows indented.
 *
 * The virtualized lists lay their headings and rows out flat — virtuoso puts
 * its own wrappers between the list and every row, so there is no group
 * element to read inside — which is why the outline is read by document order
 * rather than by nesting.
 */
export function getListOutline(): string[] {
  const list = screen.getByRole('list');
  return [...within(list).getAllByRole('heading'), ...within(list).getAllByRole('link')]
    .toSorted((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    .map((element) =>
      element.tagName === 'A'
        ? `  ${within(element).getAllByText(/.+/)[0]?.textContent}`
        : element.textContent,
    );
}
