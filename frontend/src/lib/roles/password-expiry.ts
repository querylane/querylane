import type { Timestamp } from "@bufbuild/protobuf/wkt";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { formatDistanceToNow } from "date-fns";

const SOON_THRESHOLD_DAYS = 14;

const MS_PER_DAY = 86_400_000;

type ExpiryState = "none" | "valid" | "soon" | "expired";

interface PasswordExpiry {
  label: string;
  state: ExpiryState;
}

export function passwordExpiryStatus(
  validUntil: Timestamp | undefined,
  now: Date = new Date()
) {
  if (!validUntil) {
    return { label: "No expiry", state: "none" } satisfies PasswordExpiry;
  }

  const expiresAt = timestampDate(validUntil);
  const diffMs = expiresAt.getTime() - now.getTime();
  const relative = formatDistanceToNow(expiresAt, { addSuffix: true });

  if (diffMs <= 0) {
    return {
      label: `Expired ${relative}`,
      state: "expired",
    } satisfies PasswordExpiry;
  }

  if (diffMs <= SOON_THRESHOLD_DAYS * MS_PER_DAY) {
    return {
      label: `Expires ${relative}`,
      state: "soon",
    } satisfies PasswordExpiry;
  }

  return {
    label: `Expires ${relative}`,
    state: "valid",
  } satisfies PasswordExpiry;
}

export function expiryPresentation(state: ExpiryState) {
  if (state === "expired") {
    return "expiry-expired";
  }

  if (state === "soon") {
    return "expiry-soon";
  }

  return undefined;
}
