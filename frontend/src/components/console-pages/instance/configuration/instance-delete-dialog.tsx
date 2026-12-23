"use client";

import { Trash } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/forms/input";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
} from "@/components/ui/overlays/alert-dialog/actions";
import {
  AlertDialog,
  AlertDialogContent,
} from "@/components/ui/overlays/alert-dialog/alert-dialog";
import {
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/overlays/alert-dialog/heading";
import { InlineCode } from "@/components/ui/querylane/content/inline-code";

export const InstanceDeleteDialog = ({
  instanceDisplayName,
  instanceResourceName,
  onConfirm,
  onOpenChange,
  open,
  pending,
}: {
  instanceDisplayName: string;
  instanceResourceName: string;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  pending: boolean;
}) => {
  const confirmationInputId = useId();
  const [confirmationName, setConfirmationName] = useState("");
  const isConfirmed = confirmationName === instanceResourceName;

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setConfirmationName("");
    }

    onOpenChange(nextOpen);
  };

  const handleConfirmationChange = (value: string) => {
    setConfirmationName(value);
  };

  return (
    <AlertDialog onOpenChange={handleDialogOpenChange} open={open}>
      <AlertDialogContent className="min-w-0 [overflow-wrap:anywhere] [&>*]:min-w-0">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete instance?</AlertDialogTitle>
          <AlertDialogDescription>
            Delete instance <InlineCode>{instanceDisplayName}</InlineCode> from
            Querylane? Confirm the stable resource{" "}
            <InlineCode>{instanceResourceName}</InlineCode>. This action cannot
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <label className="text-sm" htmlFor={confirmationInputId}>
            Type {instanceResourceName} to confirm
          </label>
          <Input
            autoComplete="off"
            disabled={pending}
            id={confirmationInputId}
            onValueChange={handleConfirmationChange}
            value={confirmationName}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending || !isConfirmed}
            onClick={onConfirm}
            variant="destructive"
          >
            <Trash className="size-4" />
            Delete instance
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
