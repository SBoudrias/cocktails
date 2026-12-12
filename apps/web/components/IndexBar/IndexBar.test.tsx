import { fireEvent, render, screen } from '@testing-library/react';
import IndexBar from './index';

const ALPHABET = [
  '#',
  ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)),
];
const availableIndexes = new Set(['A', 'D', 'M']);

// The drag maps the pointer onto the rail's rect: give each marker 10px of a
// rail starting at the top of the viewport
const MARKER_HEIGHT = 10;
const markerY = (index: string) =>
  ALPHABET.indexOf(index) * MARKER_HEIGHT + MARKER_HEIGHT / 2;

function mockRailRect() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 20, height: ALPHABET.length * MARKER_HEIGHT }),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

// The drag tests' shared setup: a mocked rail rect, a spy, and the bar
// rendered with the alphabet domain
function renderDragBar() {
  mockRailRect();
  const onIndexSelect = vi.fn();
  render(
    <IndexBar
      indexes={ALPHABET}
      availableIndexes={availableIndexes}
      onIndexSelect={onIndexSelect}
    />,
  );

  const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
  return { onIndexSelect, nav };
}

describe('IndexBar', () => {
  it('renders all alphabet letters plus #', () => {
    render(
      <IndexBar
        indexes={ALPHABET}
        availableIndexes={availableIndexes}
        onIndexSelect={vi.fn()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
    expect(nav).toHaveTextContent('#');
    expect(nav).toHaveTextContent('A');
    expect(nav).toHaveTextContent('Z');
  });

  it('draws dots as position markers in the dots variant', () => {
    render(
      <IndexBar
        indexes={['01', '02', '03']}
        availableIndexes={new Set(['01', '02'])}
        onIndexSelect={vi.fn()}
        variant="dots"
        ariaLabel="Group index"
      />,
    );

    // Markers exist as buttons with group labels, but no text labels on the
    // rail: the dot is the position marker
    const nav = screen.getByRole('navigation', { name: 'Group index' });
    expect(nav.textContent).toBe('');
    expect(screen.getAllByRole('button')).toHaveLength('01 02 03'.split(' ').length);
  });

  describe('keyboard activation', () => {
    it('selects a letter with content and asks for focus to follow', () => {
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      // A click without a pointer behind it (detail 0) is a keyboard activation
      fireEvent.click(screen.getByRole('button', { name: 'Jump to A' }), { detail: 0 });

      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: true });
    });

    it('jumps to the next available letter from an empty one', () => {
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Jump to B' }), { detail: 0 });

      expect(onIndexSelect).toHaveBeenLastCalledWith('D', { focus: true });
    });

    it('falls back to the previous available letter after the last one', () => {
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Jump to Z' }), { detail: 0 });

      expect(onIndexSelect).toHaveBeenLastCalledWith('M', { focus: true });
    });

    it('ignores the click that follows a pointer tap', () => {
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      // The pointer handlers already activated; a pointer click has detail >= 1
      fireEvent.click(screen.getByRole('button', { name: 'Jump to A' }), { detail: 1 });

      expect(onIndexSelect).not.toHaveBeenCalled();
    });
  });

  it('highlights the active index', () => {
    render(
      <IndexBar
        indexes={ALPHABET}
        activeIndex="M"
        availableIndexes={availableIndexes}
        onIndexSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  describe('roving focus', () => {
    it('has a single tab stop on the active letter', () => {
      render(
        <IndexBar
          indexes={ALPHABET}
          activeIndex="M"
          availableIndexes={availableIndexes}
          onIndexSelect={vi.fn()}
        />,
      );

      expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveAttribute(
        'tabIndex',
        '0',
      );
      expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
        'tabIndex',
        '-1',
      );
    });

    it('falls back to the first letter with content without an active one', () => {
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={vi.fn()}
        />,
      );

      expect(screen.getByRole('button', { name: 'Jump to A' })).toHaveAttribute(
        'tabIndex',
        '0',
      );
      expect(screen.getByRole('button', { name: 'Jump to B' })).toHaveAttribute(
        'tabIndex',
        '-1',
      );
    });

    it('moves focus between letters with content using the arrow keys', () => {
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={vi.fn()}
        />,
      );

      const aButton = screen.getByRole('button', { name: 'Jump to A' });
      aButton.focus();

      fireEvent.keyDown(aButton, { key: 'ArrowDown' });
      expect(screen.getByRole('button', { name: 'Jump to D' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'End' });
      expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'ArrowDown' });
      expect(screen.getByRole('button', { name: 'Jump to M' })).toHaveFocus();

      fireEvent.keyDown(document.activeElement ?? aButton, { key: 'Home' });
      expect(aButton).toHaveFocus();
    });
  });

  describe('drag', () => {
    it('scrubs through letters, scrolling only when the target changes', () => {
      mockRailRect();
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
      const status = screen.getByRole('status');

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: markerY('A') });
      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: false });
      expect(status).toHaveTextContent('A');

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: markerY('M') });
      expect(onIndexSelect).toHaveBeenLastCalledWith('M', { focus: false });
      expect(status).toHaveTextContent('M');

      // Still on M, then on N (empty, resolves to M): no new scroll
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: markerY('M') + 1 });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: markerY('N') });
      expect(onIndexSelect).toHaveBeenCalledTimes(['A', 'M'].length);
      expect(status).toHaveTextContent('N');
    });

    it('clamps to the first and last letters past the ends of the rail', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: markerY('D') });
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: -100 });
      expect(screen.getByRole('status')).toHaveTextContent('#');
      expect(onIndexSelect).toHaveBeenLastCalledWith('A', { focus: false });

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: 10_000 });
      expect(screen.getByRole('status')).toHaveTextContent('Z');
      expect(onIndexSelect).toHaveBeenLastCalledWith('M', { focus: false });
    });

    it('ends the drag when the pointer capture is lost', () => {
      const { onIndexSelect, nav } = renderDragBar();

      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: markerY('A') });
      expect(screen.getByRole('status')).toHaveTextContent('A');

      // The browser fires lostpointercapture however the drag ends
      fireEvent.lostPointerCapture(nav, { pointerId: 1 });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      // Moves after the drag no longer scrub
      fireEvent.pointerMove(nav, { pointerId: 1, clientY: markerY('M') });
      expect(onIndexSelect).toHaveBeenCalledTimes(1);
    });

    it('does not start a drag from a hover or a right click', () => {
      mockRailRect();
      const onIndexSelect = vi.fn();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={onIndexSelect}
        />,
      );

      const nav = screen.getByRole('navigation', { name: 'Alphabet index' });

      fireEvent.pointerMove(nav, { pointerId: 1, clientY: markerY('M') });
      fireEvent.pointerDown(nav, { pointerId: 1, button: 2, clientY: markerY('A') });

      expect(onIndexSelect).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('shows the drag bubble with the letter while dragging', () => {
      mockRailRect();
      render(
        <IndexBar
          indexes={ALPHABET}
          availableIndexes={availableIndexes}
          onIndexSelect={vi.fn()}
        />,
      );

      const nav = screen.getByRole('navigation', { name: 'Alphabet index' });

      // The bubble is the aria-hidden div — the marker button and the live
      // region also carry the letter's text
      const bubble = 'div[aria-hidden="true"]';
      fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: markerY('M') });
      expect(screen.getByText('M', { selector: bubble })).toBeInTheDocument();

      fireEvent.lostPointerCapture(nav, { pointerId: 1 });
      expect(screen.queryByText('M', { selector: bubble })).not.toBeInTheDocument();
    });
  });

  it('labels a custom index list and announces the label while dragging', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 20, height: 3 * MARKER_HEIGHT }),
    );
    render(
      <IndexBar
        indexes={['01', '02', '03']}
        availableIndexes={new Set(['01', '02'])}
        onIndexSelect={vi.fn()}
        indexInfo={(index) => ({ '01': 'Rum', '02': 'Tiki' })[index]}
        ariaLabel="Chapter index"
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Chapter index' });
    expect(nav).toHaveTextContent('01');
    expect(nav).toHaveTextContent('02');
    expect(screen.getByRole('button', { name: 'Jump to Rum' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jump to Tiki' })).toBeInTheDocument();

    fireEvent.pointerDown(nav, { pointerId: 1, button: 0, clientY: MARKER_HEIGHT * 1.5 });
    expect(screen.getByRole('status')).toHaveTextContent('Tiki');
  });
});
