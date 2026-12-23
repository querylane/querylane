"use client";

import { SectionCard } from "@/components/console-pages/layout/console-layout";
import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { SqlCodeBlock } from "@/components/ui/querylane/syntax/sql-code-block";

const RoleDefinitionTab = ({ sql }: RoleDetailViewProps) => (
  <SectionCard
    description="Reconstructed from the catalog — exact syntax may vary by PostgreSQL version."
    title="SQL definition"
  >
    <SqlCodeBlock sql={sql} />
  </SectionCard>
);

export { RoleDefinitionTab };
