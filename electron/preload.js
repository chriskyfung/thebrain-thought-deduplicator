// Preload script for contextIsolation.
// Expose a safe bridge to the renderer here if needed in the future.
globalThis.window.__THEBRAIN_DEDUP__ = { env: globalThis.process.env.NODE_ENV };