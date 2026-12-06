/** The preview frame unloads while nobody sees it, so a save does not render the page for it. */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { previewParking } from "../src/lib/preview-parking.js";

describe("previewParking", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  const record = (initial: { open: boolean; visible: boolean }) => {
    const calls: boolean[] = [];
    const parking = previewParking((parked) => calls.push(parked), initial, 1_000);
    return { calls, parking };
  };

  it("unloads at once when the pane is folded away, and loads again when it opens", () => {
    const { calls, parking } = record({ open: true, visible: true });
    parking.setOpen(false);
    assert.deepEqual(calls, [true]);
    parking.setOpen(true);
    assert.deepEqual(calls, [true, false]);
  });

  it("unloads when the tab stays hidden, and loads again when it is visible", () => {
    const { calls, parking } = record({ open: true, visible: true });
    parking.setVisible(false);
    mock.timers.tick(999);
    assert.deepEqual(calls, []);
    mock.timers.tick(1);
    assert.deepEqual(calls, [true]);
    parking.setVisible(true);
    assert.deepEqual(calls, [true, false]);
  });

  it("keeps the frame for a short visit to another tab", () => {
    const { calls, parking } = record({ open: true, visible: true });
    parking.setVisible(false);
    mock.timers.tick(500);
    parking.setVisible(true);
    mock.timers.tick(5_000);
    assert.deepEqual(calls, []);
  });

  it("starts unloaded when the pane is folded, and stays so in a visible tab", () => {
    const { calls, parking } = record({ open: false, visible: true });
    parking.setVisible(true);
    assert.deepEqual(calls, []);
    parking.setOpen(true);
    assert.deepEqual(calls, [false]);
  });

  it("opening the pane in a hidden tab waits for the tab", () => {
    const { calls, parking } = record({ open: false, visible: false });
    parking.setOpen(true);
    mock.timers.tick(5_000);
    assert.deepEqual(calls, []);
    parking.setVisible(true);
    assert.deepEqual(calls, [false]);
  });

  it("stop drops a waiting unload", () => {
    const { calls, parking } = record({ open: true, visible: true });
    parking.setVisible(false);
    parking.stop();
    mock.timers.tick(5_000);
    assert.deepEqual(calls, []);
  });
});
