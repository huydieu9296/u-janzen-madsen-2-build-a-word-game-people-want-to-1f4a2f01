// Input: drag across the board to trace a word, click cells to extend the trace, and the
// keyboard for everything else. Pointer and keyboard both feed the same trace, so a player
// can mix them freely.
export function createInput(boardEl, handlers) {
  let dragging = false;

  function cellFromEvent(event) {
    const target = event.target.closest ? event.target.closest('.cell') : null;
    if (!target || !boardEl.contains(target)) return -1;
    return Number.parseInt(target.dataset.index, 10);
  }

  boardEl.addEventListener('pointerdown', (event) => {
    const cell = cellFromEvent(event);
    if (cell < 0) return;
    event.preventDefault();
    dragging = true;
    try {
      boardEl.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is a nicety; tracing still works without it.
    }
    handlers.onTraceStart(cell);
  });

  boardEl.addEventListener('pointerover', (event) => {
    if (!dragging) return;
    const cell = cellFromEvent(event);
    if (cell >= 0) handlers.onTraceCell(cell);
  });

  boardEl.addEventListener('pointerup', () => {
    dragging = false;
    handlers.onTraceEnd();
  });
  boardEl.addEventListener('pointercancel', () => {
    dragging = false;
    handlers.onTraceEnd();
  });
  // A drag that leaves the board still ends cleanly.
  document.addEventListener('pointerup', () => {
    dragging = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    switch (event.code) {
      case 'Enter':
        event.preventDefault();
        handlers.onSubmit();
        break;
      case 'Escape':
      case 'Backspace':
        event.preventDefault();
        handlers.onClear();
        break;
      case 'KeyH':
        handlers.onHelp();
        break;
      case 'KeyN':
        handlers.onNew();
        break;
      default:
        break;
    }
  });
}
