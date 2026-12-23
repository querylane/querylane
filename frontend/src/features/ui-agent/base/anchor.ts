import { createContext, useContext } from "react";

const BaseUiAnchorContext = createContext<
  ((element: HTMLElement | null) => undefined | (() => void)) | undefined
>(undefined);

const useBaseUiAnchor = () => useContext(BaseUiAnchorContext);

export { BaseUiAnchorContext, useBaseUiAnchor };
