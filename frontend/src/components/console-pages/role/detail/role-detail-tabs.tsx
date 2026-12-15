"use client";

import { LoaderCircle } from "lucide-react";
import { lazy, Suspense } from "react";
import { RoleDefinitionTab } from "@/components/console-pages/role/detail/role-detail-definition-tab";
import { RoleGrantsTab } from "@/components/console-pages/role/detail/role-detail-grants-tab";
import { RoleMembershipTab } from "@/components/console-pages/role/detail/role-detail-membership-tab";
import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { isSection } from "@/components/console-pages/role/detail/role-detail-model";
import { RoleOverviewTab } from "@/components/console-pages/role/detail/role-detail-overview-tab";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/layout/tabs";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/ui/querylane/content/card/heading";

const RoleAccessMapTab = lazy(async () => {
  const { RoleAccessMapTab: Component } = await import(
    "@/components/console-pages/role/access-map/role-access-map-tab"
  );

  return { default: Component };
});

const RoleAccessMapFallback = () => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center" presentation="section">
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />{" "}
        Loading access map
      </CardTitle>
    </CardHeader>
    <CardContent presentation="description">
      Loading role access visualization.
    </CardContent>
  </Card>
);

const OrdinaryRoleTabs = (props: RoleDetailViewProps) => {
  const {
    belongsTo,
    grantObjects,
    grantsPartial,
    grantsReady,
    memberRows,
    section,
    setSection,
  } = props;

  const handleSectionChange = (value: string | null) => {
    if (value === null) {
      return;
    }

    if (isSection(value)) {
      setSection(value);
    }
  };

  return (
    <Tabs
      className="min-w-0"
      onValueChange={handleSectionChange}
      value={section}
    >
      <div className="min-w-0 overflow-x-auto">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="grants">
            Grants
            {grantsReady && (grantObjects.length > 0 || grantsPartial) ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {grantObjects.length}
                {grantsPartial ? " Partial" : ""}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="members">
            Membership
            {belongsTo.length + memberRows.length > 0 ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {belongsTo.length + memberRows.length}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="access-map">Access map</TabsTrigger>
          <TabsTrigger value="definition">Definition</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent className="mt-3" value="overview">
        <RoleOverviewTab {...props} />
      </TabsContent>

      <TabsContent className="mt-3" value="grants">
        <RoleGrantsTab {...props} />
      </TabsContent>

      <TabsContent className="mt-3" value="members">
        <RoleMembershipTab {...props} />
      </TabsContent>

      <TabsContent className="mt-3" value="access-map">
        <Suspense fallback={<RoleAccessMapFallback />}>
          <RoleAccessMapTab {...props} />
        </Suspense>
      </TabsContent>

      <TabsContent className="mt-3" value="definition">
        <RoleDefinitionTab {...props} />
      </TabsContent>
    </Tabs>
  );
};

export { OrdinaryRoleTabs };
