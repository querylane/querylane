export const waitForNextFrame = async () => {
  if (!("window" in globalThis)) {
    return;
  }

  const frame: PromiseWithResolvers<void> = Promise.withResolvers();

  globalThis.window.requestAnimationFrame(() => {
    frame.resolve();
  });

  await frame.promise;
};
