import type { AdminPageId } from "@/lib/admin/scope";

type NavKey = AdminPageId;

interface NavItem {
  badge?: string | number | undefined;
  /** Shown as a tooltip when the item is disabled by permissions. */
  disabledReason?: string | undefined;
  icon: React.ComponentType<{ className?: string }>;
  isActive?: boolean | undefined;
  isDisabled?: boolean | undefined;
  key: NavKey;
  label: string;
}

interface NavSection {
  items: NavItem[];
  title: string;
}

export type { NavKey, NavSection };
