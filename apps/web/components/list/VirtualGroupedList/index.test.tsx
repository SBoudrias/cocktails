import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { setupApp } from '#/vitest.setup';
import VirtualGroupedList from './index';

type Row = { href: string; name: string };

const rows: Row[] = [
  { href: '/r/apple', name: 'Apple' },
  { href: '/r/avocado', name: 'Avocado' },
  { href: '/r/banana', name: 'Banana' },
  { href: '/r/cherry', name: 'Cherry' },
];

const groups = [
  { label: 'A', count: 2 },
  { label: 'B', count: 1 },
  { label: 'C', count: 1 },
];

const renderRow = (row: Row) => <a href={row.href}>{row.name}</a>;

/** The rail's dot for a group label. */
function dot(label: string) {
  const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
  return within(nav).getByRole('button', { name: `Jump to ${label}` });
}

/**
 * Moves the sticky slot's group the way virtuoso does — the mutation the
 * wrapper's observer reads as the topmost visible group's report.
 */
async function reportTopGroup(groupIndex: number) {
  const slot = document.querySelector('[role="list"] div.sticky [data-item-index]');
  await act(async () => {
    slot?.setAttribute('data-item-index', String(groupIndex));
  });
}

/** The list as every test here starts: three letters, four rows. */
async function setupList() {
  await setupApp(
    <VirtualGroupedList groups={groups} items={rows} renderItem={renderRow} />,
  );
}

/**
 * The signature gate's starting state: the list mounted under fake timers,
 * its marker on the first group — the first report paints at once, there is
 * no painted group to measure a leap against yet.
 */
async function setupPaintedList() {
  await setupList();
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  await reportTopGroup(0);
  expect(dot('A')).toHaveAttribute('aria-current', 'true');
}

describe('VirtualGroupedList', () => {
  it('numbers every heading and row across the whole list outline', async () => {
    await setupList();

    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    // A heading and its rows each take one position, and the whole list's
    // size rides on every one of them, mounted or not
    expect(items.map((item) => item.getAttribute('aria-posinset'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
    expect(items.map((item) => item.getAttribute('aria-setsize'))).toEqual(
      items.map(() => '7'),
    );
  });

  it('marks each group’s first and last row with the frame edges they close', async () => {
    await setupApp(
      <VirtualGroupedList
        groups={[
          { label: 'A', count: 3 },
          { label: 'B', count: 1 },
        ]}
        items={rows}
        renderItem={renderRow}
      />,
    );

    const edgeOf = (name: string) =>
      screen
        .getByRole('link', { name })
        .closest("[data-frame='row']")
        ?.getAttribute('data-edge');

    // The frame of a three-row group: its first row closes the top edge, its
    // last the bottom, and the row between closes neither
    expect(edgeOf('Apple')).toBe('start');
    expect(edgeOf('Avocado')).toBeNull();
    expect(edgeOf('Banana')).toBe('end');
    // A one-row group closes both edges itself
    expect(edgeOf('Cherry')).toBe('start end');
  });

  it('letters each group on the rail', async () => {
    await setupList();

    const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
    expect(nav.textContent).toBe(groups.map((group) => group.label).join(''));
    expect(within(nav).getAllByRole('button')).toHaveLength(groups.length);
  });

  it('hides the rail when there is nothing to jump between', async () => {
    await setupApp(
      <VirtualGroupedList
        groups={[{ label: 'A', count: rows.length }]}
        items={rows}
        renderItem={renderRow}
      />,
    );

    expect(screen.queryByRole('navigation', { name: 'Alphabet index' })).toBeNull();
  });

  it('moves the marker to the jumped group at once and brings focus into it', async () => {
    await setupList();

    // A keyboard jump: the click carries no pointer behind it
    fireEvent.click(dot('C'), { detail: 0 });

    expect(dot('C')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: 'Cherry' })).toHaveFocus();
  });

  it('follows the sticky slot’s group as the list scrolls', async () => {
    await setupList();

    await reportTopGroup(1);
    expect(dot('B')).toHaveAttribute('aria-current', 'true');

    await reportTopGroup(2);
    expect(dot('C')).toHaveAttribute('aria-current', 'true');
  });

  it('holds a distant report until it persists in the sticky slot', async () => {
    await setupPaintedList();

    // A report that leaps two groups is the signature of a mis-mapped
    // render: held, not painted
    await reportTopGroup(2);
    expect(dot('A')).toHaveAttribute('aria-current', 'true');

    // A genuine leap persists the whole window and then paints
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(dot('C')).toHaveAttribute('aria-current', 'true');
  });

  it('drops a leap the measured correction reverts inside the window', async () => {
    await setupPaintedList();

    // Momentum scrolling into unmeasured territory pins the last group in
    // the slot for a few frames: held, then the correction puts A back
    await reportTopGroup(2);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    await reportTopGroup(0);

    // Past the held leap's window the marker never left A
    await act(async () => {
      vi.advanceTimersByTime(150);
    });
    expect(dot('A')).toHaveAttribute('aria-current', 'true');
  });
});
