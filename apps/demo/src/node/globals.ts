/** The few parts of `process` and `Buffer` that the runtime uses. Import it before the runtime. */

const line = (write: (text: string) => void) => ({ isTTY: false, write: (text: string) => write(text.trimEnd()) });

Object.assign(globalThis, {
  process: {
    env: {},
    pid: 1,
    platform: "browser",
    arch: "wasm",
    version: "no Node",
    cwd: () => "/site",
    uptime: () => performance.now() / 1000,
    memoryUsage: () => ({ rss: 0 }),
    stdout: line(() => {}),
    stderr: line((text) => console.warn(text)),
  },
  Buffer: { from: (bytes: Uint8Array) => bytes },
});

export {};
