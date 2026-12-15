import type { ChangeDetails } from "@ui-sdk/core";
import { dispatch } from "@ui-sdk/core";

const dispatchBaseUiChange = <Value, Reason extends string>(
  callback:
    | ((value: Value, details: ChangeDetails<Reason>) => void)
    | undefined,
  value: Value,
  details: { event: Event; cancel: () => void; reason: Reason }
) => {
  if (
    dispatch({ options: () => ({ onChange: callback }) }, "onChange", value, {
      reason: details.reason,
      event: details.event,
    })
  ) {
    details.cancel();

    details.event.preventDefault();
  }
};

export { dispatchBaseUiChange };
