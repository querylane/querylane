import { ChevronRight } from "lucide-react";
import { useId } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";

export const UiConfiguredContinueAction = ({
  canContinue,
  isValid,
  onContinue,
}: {
  canContinue: boolean;
  isValid: boolean;
  onContinue: () => void;
}) => {
  const disabledReasonId = useId();

  const disabledReason = isValid
    ? "Test this connection before continuing."
    : "Complete the required connection fields before continuing.";

  const button = (
    <Button
      aria-describedby={canContinue ? undefined : disabledReasonId}
      className="h-9"
      disabled={!canContinue}
      focusableWhenDisabled={true}
      onClick={onContinue}
      presentation="onboarding-primary"
    >
      Continue
      <ChevronRight className="size-4" />
    </Button>
  );

  if (canContinue) {
    return button;
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger render={button} />
        <TooltipContent>{disabledReason}</TooltipContent>
      </Tooltip>
      <span className="sr-only" id={disabledReasonId}>
        {disabledReason}
      </span>
    </>
  );
};
