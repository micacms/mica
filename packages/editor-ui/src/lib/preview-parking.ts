/**
 * When the preview frame unloads. The dev server loads every open page again
 * after each save, so a page that nobody sees costs a render on each save.
 */

/** A tab that stays hidden this long unloads its preview. A short visit to another tab keeps it. */
export const HIDDEN_MS = 30_000;

export interface PreviewParking {
  /** The preview pane is open (true) or folded away (false). */
  setOpen(open: boolean): void;
  /** The browser tab is visible (true) or hidden (false). */
  setVisible(visible: boolean): void;
  /** Stops the timer. */
  stop(): void;
}

/**
 * Calls `onChange(true)` when the frame must unload: at once when the pane is
 * folded away, after `hiddenMs` when the tab is hidden. Calls `onChange(false)`
 * when the pane is open in a visible tab again.
 */
export function previewParking(
  onChange: (parked: boolean) => void,
  initial: { open: boolean; visible: boolean },
  hiddenMs = HIDDEN_MS,
): PreviewParking {
  let open = initial.open;
  let visible = initial.visible;
  let parked = !open;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const set = (value: boolean): void => {
    if (value === parked) return;
    parked = value;
    onChange(value);
  };

  const update = (): void => {
    clearTimeout(timer);
    timer = undefined;
    if (!open) set(true);
    else if (visible) set(false);
    else if (!parked) timer = setTimeout(() => set(true), hiddenMs);
  };

  update();
  return {
    setOpen(value) {
      open = value;
      update();
    },
    setVisible(value) {
      visible = value;
      update();
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
