import { fireEvent, render, screen } from '@testing-library/react';
import IndexBar from './index';

const groups = ['A', 'D', 'M', 'Z'];

// The drag maps the pointer onto the rail's rect: give each dot 10px of a
// rail starting at the top of the viewport
const DOT_HEIGHT = 10;
const dotY = (index: string) => groups.indexOf(index) * DOT_HEIGHT + DOT_HEIGHT / 2;

function mockRailRect() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 20, height: groups.length * DOT_HEIGHT }),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

// The drag tests' shared setup: a mocked rail rect, a spy, and the bar
// rendered with the group domain
function renderDragBar() {
  mockRailRect();
  const onIndexSelect = vi.fn();
  render(<IndexBar indexes={groups} onIndexSelect={onIndexSelect} />);

  const nav = screen.getByRole('navigation', { name: 'Group index' });
  return { onIndexSelect, nav };
}

describe('IndexBar', () => {
  it('marks each group with its letter when the labels are short', () => {
    render(<IndexBar indexes={groups} onIndexSelect={vi.fn()} />);

    const nav = screen.getByRole('navigation', { name: 'Group index' });
    // The A–Z rail draws readable letters, one per group, all decoration:
    // the button beside each names the jump
    expect(nav.textContent).toBe(groups.join(''));
    expect(screen.getAllByRole('button')).toHaveLength(groups.length);
  });

  it('keeps dots, titled by their group, when the labels are long', () => {
    const cities = ['Chicago, IL', 'Toronto, ON'];
    render(<IndexBar indexes={cities} onIndexSelect={vi.fn()} />);

    const nav = screen.getByRole('navigation', { name: 'Group index' });
    // A city names too long to letter: the rail draws position markers
    expect(nav.textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Jump to Chicago, IL' })).toHaveAttribute(
      'title',
      'Chicago, IL',
    );
  });

  it('renders nothing when there is at most one group', () => {
    const { rerender } = render(<IndexBar indexes={[]} onIndexSelect={vi.fn()} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    rerender(<IndexBar indexes={['A']} onIndexSelect={vi.fn()} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('labels each dot by the group it jumps to', () => {
    render(<IndexBar indexes={groups} onIndexSelect={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Jump to D' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Jump to Chicago, IL' }),
    ).not.toBeInTheDocument();
  });

  describe('keyboard activation', () => {
    it('activates a dot with focus to follow', () => {
      const onIndexSelect = vi.fn();
      render(<IndexBar indexes={groups} onIndexSelect={onIndexSelect} />);

      // A click without a pointer behind it (detail 0) is a keyboard activation
      fireEvent.click(screen.getByRole('button', { name: 'Jump to A' }), { detail: 0 });

      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: true });
    });

    it('ignores the click that follows a pointer tap', () => {
      const onIndexSelect = vi.fn();
      render(<IndexBar indexes={groups} onIndexSelect={onIndexSelect} />);

      // The pointer handlers already activated; a pointer click has detail >= 1
      fireEvent.click(screen.getByRole('button', { name: 'Jump to A' }), { detail: 1 });

      expect(onIndexSelect).not.toHaveBeenCalled();
    });
  });

  it('marks the active group', () => {
    render(<IndexBar indexes={groups} activeIndex="M" onIndexSelect={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  describe('roving focus', () => {
    it('has a single tab stop on the active group', () => {
      render(<IndexBar indexes={groups} activeIndex="M" onIndexSelect={vi.fn()} />);

      expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveAttribute(
        'tabIndex',
        '0',
      );
      expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
        'tabIndex',
        '-1',
      );
    });

    it('falls back to the first dot without an active one', () => {
      render(<IndexBar indexes={groups} onIndexSelect={vi.fn()} />);

      expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
        'tabIndex',
        '0',
      );
    });

    it('falls back to the first dot when activeIndex is not in the current domain', () => {
      render(
        <IndexBar indexes={groups} activeIndex="Chapter 1" onIndexSelect={vi.fn()} />,
      );

      expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
        'tabIndex',
        '0',
      );
      expect(screen.getByRole('button', { name: 'Jump to D' })).toHaveAttribute(
        'tabIndex',
        '-1',
      );
    });

    it('moves focus between dots using the arrow keys', () => {
      render(<IndexBar indexes={groups} onIndexSelect={vi.fn()} />);

      const aButton = screen.getByRole('button', { name: 'Jump to A' });
      aButton.focus();

      fireEvent.keyDown(aButton, { key: 'ArrowDown' });
      expect(screen.getByRole('button', { name: 'Jump to D' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'End' });
      expect(screen.getByRole('button', { name: 'Jump to Z' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'ArrowDown' });
      expect(screen.getByRole('button', { name: 'Jump to Z' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'Home' });
      expect(aButton).toHaveFocus();
    });
  });

  describe('drag', () => {
    it('scrubs through groups, scrolling only when the group changes', () => {
      mockRailRect();
      const onIndexSelect = vi.fn();
      render(<IndexBar indexes={groups} onIndexSelect={onIndexSelect} />);

      const nav = screen.getByRole('navigation', { name: 'Group index' });
      const status = screen.getByRole('status');

      // Nothing at touchdown — the scrub starts when the finger moves
      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('A') });
      expect(onIndexSelect).not.toHaveBeenCalled();

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('A') });
      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: false });
      expect(status).toHaveTextContent('A');

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') });
      expect(onIndexSelect).toHaveBeenLastCalledWith('M', { focus: false });
      expect(status).toHaveTextContent('M');

      // Still on M: no new scroll
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') + 1 });
      expect(onIndexSelect).toHaveBeenCalledTimes(['A', 'M'].length);
    });

    it('jumps on a press-and-release that never left its dot', () => {
      const { onIndexSelect, nav } = renderDragBar();

      // A press-and-release within the slop is a tap: it jumps
      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('D') });
      fireEvent.pointerUp(nav, { pointerId: 1, clientY: dotY('D') + 2 });
      expect(onIndexSelect).toHaveBeenLastCalledWith('D', { focus: false });
      expect(screen.getByRole('status')).toHaveTextContent('D');

      // The browser fires a click after the tap; its detail-1 is ignored
      // (the tap already jumped)
      fireEvent.click(screen.getByRole('button', { name: 'Jump to D' }), { detail: 1 });
      expect(onIndexSelect).toHaveBeenCalledTimes(1);
    });

    it('does not jump on a release after a real drag', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('A') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') });
      const callsAfterScrub = onIndexSelect.mock.calls.length;
      expect(callsAfterScrub).toBeGreaterThan(0);

      // The release comes far from the touchdown: not a tap
      fireEvent.pointerUp(nav, { pointerId: 1, clientY: dotY('M') + 20 });
      expect(onIndexSelect).toHaveBeenCalledTimes(callsAfterScrub);
    });

    it('clamps to the first and last dots past the ends of the rail', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('D') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: -100 });
      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: false });

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: 10_000 });
      expect(onIndexSelect).toHaveBeenLastCalledWith('Z', { focus: false });
    });

    it('ends the drag when the pointer capture is lost', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('A') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('A') });
      expect(screen.getByRole('status')).toHaveTextContent('A');

      // The browser fires lostpointercapture however the drag ends
      fireEvent.lostPointerCapture(nav, { pointerId: 1 });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      // Moves after the drag no longer scrub
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') });
      expect(onIndexSelect).toHaveBeenCalledTimes(1);
    });

    it('does not start a drag from a hover or a right click', () => {
      mockRailRect();
      const onIndexSelect = vi.fn();
      render(<IndexBar indexes={groups} onIndexSelect={onIndexSelect} />);

      const nav = screen.getByRole('navigation', { name: 'Group index' });

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') });
      fireEvent.pointerDown(nav, { pointerId: 1, button: 2, clientY: dotY('A') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('M') });

      expect(onIndexSelect).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('ignores a second pointer while scrubbing', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: dotY('A') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: dotY('A') });
      fireEvent.pointerMove(nav, { pointerId: 2, clientY: dotY('Z') });
      fireEvent.lostPointerCapture(nav, { pointerId: 2 });

      expect(onIndexSelect).toHaveBeenCalledTimes(1);
      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: false });
      expect(screen.getByRole('status')).toHaveTextContent('A');
    });
  });
});
