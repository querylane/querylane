"use client";

import { TriangleExclamationPoint } from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";

interface SqlNoticesProps {
  headingLevel?: 2 | 3 | 4;
  notices: readonly string[];
  title?: string;
}

interface VisibleSqlNotice {
  id: string;
  text: string;
}

const buildVisibleSqlNotices = (notices: readonly string[]) => {
  const visibleNotices: VisibleSqlNotice[] = [];

  for (const notice of notices) {
    const text = notice.trim();

    if (text.length === 0) {
      continue;
    }

    visibleNotices.push({ id: `notice-${visibleNotices.length + 1}`, text });
  }

  return visibleNotices;
};

const headingTags = { 2: "h2", 3: "h3", 4: "h4" } as const;

export const SqlNotices = ({
  headingLevel = 2,
  notices,
  title = "Database notices",
}: SqlNoticesProps) => {
  const visibleNotices = buildVisibleSqlNotices(notices);

  if (visibleNotices.length === 0) {
    return null;
  }

  const Heading = headingTags[headingLevel];

  return (
    <Alert>
      <TriangleExclamationPoint aria-hidden="true" className="size-4" />
      <AlertTitle>
        <Heading>{title}</Heading>
      </AlertTitle>
      <AlertDescription>
        <ul
          aria-label={title}
          className="mt-2 flex flex-col gap-1 text-left font-mono text-xs text-foreground/85"
        >
          {visibleNotices.map((notice) => (
            <li key={notice.id}>{notice.text}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
};
