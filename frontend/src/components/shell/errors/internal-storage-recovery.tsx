import { useState } from "react";
import { DEFAULT_CONFIG_FILE_PATH } from "@/components/instance-connection/config-managed/guidance";
import { buildResetConfigCommand } from "@/components/shell/errors/internal-storage-recovery-command";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlays/dialog/layout";
import { Button } from "@/components/ui/querylane/buttons/button";

const InternalStorageRecoveryDialog = ({
  configFilePath = DEFAULT_CONFIG_FILE_PATH,
}: {
  configFilePath?: string | undefined;
}) => {
  const [open, setOpen] = useState(false);
  const resetCommand = buildResetConfigCommand(configFilePath);

  const openRecoveryDialog = () => {
    setOpen(true);
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            className="h-auto shrink-0"
            onClick={openRecoveryDialog}
            presentation="recovery"
            size="sm"
            variant="destructive"
          >
            Reconfigure internal storage
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Reconfigure internal storage</DialogTitle>
          <DialogDescription>
            Stop Querylane, reset the saved internal storage selection, then
            restart the server to open setup again.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <div className="text-sm font-medium">Configuration file</div>
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
              <code className="min-w-0 flex-1 text-xs break-all">
                {configFilePath}
              </code>
              <CopyIconButton
                ariaLabel="Copy configuration file path"
                value={configFilePath}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">Reset command</div>
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
              <code className="min-w-0 flex-1 text-xs break-all">
                {resetCommand}
              </code>
              <CopyIconButton
                ariaLabel="Copy reset command"
                value={resetCommand}
              />
            </div>
          </div>

          <p className="text-sm leading-6 text-muted-foreground">
            Querylane creates a backup and preserves your other settings. The
            command removes only the saved database or embedded storage
            selection.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const InternalStorageRecoveryAction = ({
  configFilePath,
  show,
}: {
  configFilePath?: string | undefined;
  show: boolean;
}) => {
  if (!show) {
    return null;
  }

  return <InternalStorageRecoveryDialog configFilePath={configFilePath} />;
};

export { InternalStorageRecoveryAction, InternalStorageRecoveryDialog };
