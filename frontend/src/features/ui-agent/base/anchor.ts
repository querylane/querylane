import { createContext, useContext } from "react";

const BaseUiAnchorContext = createContext<
  ((element: HTMLElement | null) => undefined | (() => void)) | undefined
>(undefined);

function useBaseUiAnchor() {
  return useContext(BaseUiAnchorContext);
}

export { BaseUiAnchorContext, useBaseUiAnchor };
