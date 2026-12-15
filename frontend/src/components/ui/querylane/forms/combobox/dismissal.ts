import { createContext } from "react";

const ComboboxDismissContext = createContext<{
  closeFromOutside: () => void;
  allowFocusReturn: () => boolean;
} | null>(null);

export { ComboboxDismissContext };
