/**
 * Capturing, passive listeners for the user's first input of each kind —
 * the handler is a pure backstop (it only reads that the input happened,
 * never preventing or handling the event itself), so capture sees the
 * finger before any inner handler and passive never blocks the scroller.
 * Returns the cleanup.
 */
export function onAnyUserInput(handle: () => void): () => void {
  window.addEventListener('touchstart', handle, { capture: true, passive: true });
  window.addEventListener('wheel', handle, { capture: true, passive: true });
  window.addEventListener('keydown', handle, { capture: true, passive: true });
  return () => {
    window.removeEventListener('touchstart', handle, { capture: true });
    window.removeEventListener('wheel', handle, { capture: true });
    window.removeEventListener('keydown', handle, { capture: true });
  };
}
