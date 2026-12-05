// Input: drag across the board to trace a word, and the keyboard for everything else.
// Pointer and keyboard both feed the same trace, so a player can mix them freely.
//
// Dragging subtlety: pointerdown captures the pointer to the board, and while a pointer
// is captured every pointer event retargets to the board — event.target is the board,
// never the cell under the pointer. So mid-drag the cell is resolved by coordinates
// (document.elementFromPoint), not from the event target; the pointerover handler below
// is only the fallback for a browser where capture did not happen.
export function createInput(boardEl, handlers) {
  let dragging = false;

  function cellFromEvent(event) {
    const target = event.target.closest ? event.target.closest('.cell') : null;
    if (!target || !boardEl.contains(target)) return -1;
    return Number.parseInt(target.dataset.index, 10);
  }

  /** The cell under the pointer's coordinates, whatever the event target is. */
  function cellAtPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const cell = el && el.closest ? el.closest('.cell') : null;
    if (!cell || !boardEl.contains(cell)) return -1;
    return Number.parseInt(cell.dataset.index, 10);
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

  // The drag path: pointermove fires through the whole drag (capture keeps it coming
  // to the board), and the cell comes from the pointer's coordinates.
  boardEl.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const cell = cellAtPoint(event.clientX, event.clientY);
    if (cell >= 0) handlers.onTraceCell(cell);
  });

  // Fallback when capture did not happen: pointerover already names the cell.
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
