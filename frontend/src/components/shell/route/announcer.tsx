"use client";

import { useLocation } from "@tanstack/react-router";
import { isNonEmptyString } from "@/lib/value-guards";

const databasePageName = (segments: string[]) => {
  if (!isNonEmptyString(segments[3])) {
    return "Instance overview";
  }

  if (segments[4] === "explorer") {
    return "Data explorer";
  }

  if (segments[4] === "extensions") {
    return "Extensions";
  }

  if (segments[4] === "sql") {
    return "SQL workbench";
  }

  return "Database overview";
};

const instancePageName = (segments: string[]) => {
  const { 2: sub } = segments;

  if (!isNonEmptyString(sub)) {
    return "Instance overview";
  }

  if (sub === "configuration") {
    return "Instance configuration";
  }

  if (sub === "roles") {
    return isNonEmptyString(segments[3]) ? "Role detail" : "Roles";
  }

  if (sub === "databases") {
    return databasePageName(segments);
  }

  return "Querylane";
};

const pathnameToPageName = (pathname: string) => {
  if (pathname === "/" || pathname === "") {
    return "Home";
  }

  const segments = pathname.split("/").filter(Boolean);

  const [resource] = segments;

  switch (resource ?? "") {
    case "setup": {
      return "Setup";
    }
    case "new-instance": {
      return "New instance";
    }
    case "access-denied": {
      return "Access denied";
    }
    case "instances": {
      return instancePageName(segments);
    }

    default: {
      return "Querylane";
    }
  }
};

export const RouteAnnouncer = () => {
  const pathname = useLocation({ select: (location) => location.pathname });
  const announcement = pathnameToPageName(pathname);

  return (
    <output aria-atomic="true" aria-live="polite" className="sr-only">
      {announcement}
    </output>
  );
};
