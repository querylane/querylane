let setupRequiredHandler: (() => void) | undefined;

export const registerSetupRequiredHandler = (handler: () => void) => {
  setupRequiredHandler = handler;
};

export const markSetupRequired = () => {
  setupRequiredHandler?.();
};
