import type { Dispatch, SetStateAction } from "react";
import { createContext, useContext, useEffect, useId, useState } from "react";

const DataValueDialogOpenContext = createContext<string | null>(null);

const DataValueDialogSetterContext = createContext<Dispatch<
  SetStateAction<string | null>
> | null>(null);

const useDataValueDialogState = () => {
  const openDialogId = useContext(DataValueDialogOpenContext);
  const setOpenDialogId = useContext(DataValueDialogSetterContext);
  const dialogId = useId();
  const [localOpen, setLocalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const open = setOpenDialogId ? openDialogId === dialogId : localOpen;

  const clearOwnedDataValueDialogOnUnmount =
    function clearOwnedDataValueDialogOnUnmount() {
      return () => {
        setOpenDialogId?.((current) => (current === dialogId ? null : current));
      };
    };

  useEffect(clearOwnedDataValueDialogOnUnmount, [dialogId, setOpenDialogId]);

  const openDialog = () => {
    setMounted(true);

    if (!setOpenDialogId) {
      setLocalOpen(true);

      return;
    }

    setOpenDialogId((current) => current ?? dialogId);
  };

  const onOpenChange = (nextOpen: boolean) => {
    if (!setOpenDialogId) {
      setLocalOpen(nextOpen);

      return;
    }

    if (nextOpen) {
      setOpenDialogId((current) => current ?? dialogId);

      return;
    }

    setOpenDialogId((current) => (current === dialogId ? null : current));
  };

  return { mounted, onOpenChange, open, openDialog };
};

export {
  DataValueDialogOpenContext,
  DataValueDialogSetterContext,
  useDataValueDialogState,
};
