"use client";

import { TriangleExclamationPoint } from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";

type RolesAccessMapNoticeProps =
  | { failedRequestCount: number; kind: "failed" }
  | { kind: "partial"; visible: boolean };

const RolesAccessMapNotice = (props: RolesAccessMapNoticeProps) => {
  if (props.kind === "failed") {
    if (props.failedRequestCount === 0) {
      return null;
    }

    return (
      <output className="block text-sm text-warning-700 dark:text-warning-300">
        {`${props.failedRequestCount} access request${
          props.failedRequestCount === 1 ? "" : "s"
        } could not be loaded. The map shows the available data.`}
      </output>
    );
  }

  if (!props.visible) {
    return null;
  }

  const title = "Some access data is not shown";

  const description =
    "The access map reached a result or request limit. It shows available results; counts and relationships may be incomplete.";

  return (
    <Alert role="presentation">
      <TriangleExclamationPoint aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <output aria-label={title}>{description}</output>
      </AlertDescription>
    </Alert>
  );
};

export { RolesAccessMapNotice };
