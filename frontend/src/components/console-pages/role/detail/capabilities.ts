"use client";

import { timestampDate } from "@bufbuild/protobuf/wkt";
import {
  Clock,
  Copy,
  Database,
  Hash,
  LogIn,
  Network,
  ShieldExclamationPoint,
  ShieldOff,
  UserPlus,
} from "lucide-react";
import type { ComponentType } from "react";
import { connLimitDescription } from "@/components/console-pages/role/detail/detail-copy";
import type { RoleAttributes } from "@/protogen/querylane/console/v1alpha1/role_pb";

interface Capability {
  danger?: boolean;
  description: string;
  icon: ComponentType<{ className?: string }>;
  keyword: string;
  on: boolean;
  value?: string;
}

const capabilities = (attributes: RoleAttributes | undefined) => {
  const connLimit = attributes?.connectionLimit ?? -1;
  const validUntil = attributes?.validUntil;

  return [
    {
      description: "Can connect to the database.",
      icon: LogIn,
      keyword: "LOGIN",
      on: Boolean(attributes?.canLogin),
    },
    {
      danger: true,
      description: "Bypasses every permission check.",
      icon: ShieldExclamationPoint,
      keyword: "SUPERUSER",
      on: Boolean(attributes?.isSuperuser),
    },
    {
      description: "Can create new databases.",
      icon: Database,
      keyword: "CREATEDB",
      on: Boolean(attributes?.canCreateDatabase),
    },
    {
      description: "Can create, drop, and grant non-superuser roles.",
      icon: UserPlus,
      keyword: "CREATEROLE",
      on: Boolean(attributes?.canCreateRole),
    },
    {
      danger: true,
      description: "Can initiate replication and use streaming.",
      icon: Copy,
      keyword: "REPLICATION",
      on: Boolean(attributes?.canReplicate),
    },
    {
      danger: true,
      description: "Skips Row-Level Security policies.",
      icon: ShieldOff,
      keyword: "BYPASSRLS",
      on: Boolean(attributes?.bypassesRls),
    },
    {
      description: "Inherits privileges of roles it's a member of.",
      icon: Network,
      keyword: "INHERIT",
      on: attributes?.inheritsByDefault !== false,
    },
    {
      description: connLimitDescription(connLimit),
      icon: Hash,
      keyword: "CONNECTION LIMIT",
      on: connLimit >= 0,
      value: connLimit < 0 ? "Unlimited" : String(connLimit),
    },
    {
      danger: Boolean(validUntil),
      description: validUntil
        ? "Login is rejected after this date."
        : "Password never expires.",
      icon: Clock,
      keyword: "VALID UNTIL",
      on: Boolean(validUntil),
      value: validUntil
        ? timestampDate(validUntil).toLocaleDateString()
        : "Never",
    },
  ] satisfies Capability[];
};

export type { Capability };

export { capabilities };
