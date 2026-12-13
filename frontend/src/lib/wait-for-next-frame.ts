export function waitForNextFrame() {
  if (globalThis.window === undefined) {
    return Promise.resolve();
  }

  const frame: PromiseWithResolvers<void> = Promise.withResolvers();

  globalThis.window.requestAnimationFrame(() => {
    frame.resolve();
  });

  return frame.promise;
}
