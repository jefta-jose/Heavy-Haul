// Keeps keyboard focus inside an open dialog and puts it back where it was when the dialog closes (2026-12-10).
// An overlay is marked role="dialog" aria-modal="true" in index.html; this makes Tab and Shift+Tab stay in it, which
// matters on the web build, where the garage behind is still full of buttons.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function inside(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(e => e.getClientRects().length > 0);
}

// Trap focus in `overlay`, move it to `initial` (or the first focusable), and return a function that releases it and
// restores the previous focus. Safe to call on a hidden overlay: it simply does nothing until something is focusable.
export function trapFocus(overlay, initial = null) {
  if (!overlay) return () => {};
  const previous = document.activeElement;
  const onKey = e => {
    if (e.key !== 'Tab') return;
    const list = inside(overlay);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  };
  overlay.addEventListener('keydown', onKey);
  const first = initial ?? inside(overlay)[0];
  if (first?.focus) first.focus({ preventScroll: true });
  return () => {
    overlay.removeEventListener('keydown', onKey);
    if (previous?.focus) previous.focus({ preventScroll: true });
  };
}
