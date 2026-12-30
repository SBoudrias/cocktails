import { act, fireEvent, render, screen } from '@testing-library/react';
import { onTestFinished } from 'vitest';
import IndexedList from './index';

type TestItem = { id: string; name: string };

const renderItem = (item: TestItem) => (
  <li key={item.id}>
    <a href={`/${item.id}`}>{item.name}</a>
  </li>
);

const letterConfig = {
  groupBy: (item: TestItem) => item.name[0]!.toUpperCase(),
  sortItemBy: (a: TestItem, b: TestItem) => a.name.localeCompare(b.name),
  sortHeaderBy: (a: string, b: string) => a.localeCompare(b),
};

const fruits = [
  { id: '1', name: 'Apple' },
  { id: '2', name: 'Avocado' },
  { id: '3', name: 'Banana' },
];

// Keyboard activation: a click without a pointer behind it
const pressDot = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }), { detail: 0 });

function spyOnScrolls() {
  cleanupMocks();
  const scrolled: Array<string | undefined> = [];
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
    this: HTMLElement,
  ) {
    scrolled.push(this.dataset.header);
  });
  return scrolled;
}

/** Undo the spies and global stubs a test sets once that test ends. */
function cleanupMocks(): void {
  onTestFinished(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
}

/** The shared setup of the observer-driven tests: the observer stub, the
 * rendered list, and its A/B group elements. Returns the report channel
 * that delivers one intersection report for a group to the live
 * observer, with the groups it can report on. */
function stubObserverWithGroups() {
  cleanupMocks();
  let reportIntersections:
    | ((entries: Array<{ target: Element; isIntersecting: boolean }>) => void)
    | undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(report: typeof reportIntersections) {
        reportIntersections = report;
      }
      observe() {}
      disconnect() {}
    },
  );

  render(<IndexedList items={fruits} renderItem={renderItem} config={letterConfig} />);

  const groups = {
    A: screen.getByRole('group', { name: 'A' }).closest('[data-header]'),
    B: screen.getByRole('group', { name: 'B' }).closest('[data-header]'),
  };
  const report = (target: Element | null, isIntersecting: boolean) =>
    act(() => {
      if (target) reportIntersections?.([{ target, isIntersecting }]);
    });
  return { report, groups };
}

describe('IndexedList', () => {
  it('draws one dot per group, no text on the rail', () => {
    render(<IndexedList items={fruits} renderItem={renderItem} config={letterConfig} />);

    const nav = screen.getByRole('navigation', { name: 'Group index' });
    expect(nav.textContent).toBe('');
    expect(screen.getAllByRole('button')).toHaveLength(
      fruits
        .map((fruit) => fruit.name[0])
        .filter((letter, i, all) => all.indexOf(letter) === i).length,
    );
  });

  it('hides the bar and skips observing when there is nothing to jump between', () => {
    cleanupMocks();
    const observe = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = observe;
        disconnect() {}
      },
    );

    render(
      <IndexedList items={[fruits[0]!]} renderItem={renderItem} config={letterConfig} />,
    );

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(observe).not.toHaveBeenCalled();
  });

  it('scrolls to the group and moves focus into it on a keyboard jump', () => {
    const scrolled = spyOnScrolls();
    render(<IndexedList items={fruits} renderItem={renderItem} config={letterConfig} />);

    pressDot('Jump to B');

    expect(scrolled).toEqual(['B']);
    expect(screen.getByRole('link', { name: 'Banana' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('highlights the topmost group crossing the viewport band', () => {
    const { report, groups } = stubObserverWithGroups();
    const groupA = groups.A;
    const groupB = groups.B;

    report(groupB, true);
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // Scrolling up: A's bottom enters the band while B's top is still in it
    report(groupA, true);
    expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // Back down: A leaves, B is the only group crossing
    report(groupA, false);
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('holds the marker on a jump while stale observer reports arrive, until its own landing confirms', () => {
    const { report, groups } = stubObserverWithGroups();
    const groupA = groups.A;
    const groupB = groups.B;

    // A fast scrub: the bar jumps to B, and while the flight is live the
    // observer delivers a stale report of A still crossing — the marker
    // must not flicker back
    pressDot('Jump to B');
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    report(groupA, true);
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // A leaves the band (the stale report's last word) — still no flicker
    report(groupA, false);
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // B's own landing arrives: the flight confirms and hands the marker
    // back to the observer
    report(groupB, true);
    expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // From here the observer's truth paints again: a later genuine change
    // of the topmost crossing group wins
    report(groupA, true);
    expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});
