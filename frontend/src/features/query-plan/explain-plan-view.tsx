"use client";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/querylane/layout/tabs";
import { parseExplainPlan } from "./explain-plan-model";
import { PlanExplorer } from "./explorer";
import { RawPlan } from "./raw-plan";

const ExplainPlanView = ({
  analyze,
  rawPlan,
}: {
  analyze: boolean;
  rawPlan: string;
}) => {
  const plan = parseExplainPlan(rawPlan) ?? undefined;

  if (!plan) {
    return (
      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        data-agent-hidden={true}
        presentation="flush"
        render={<section aria-label="Query plan" />}
        value="raw"
      >
        <TabsList aria-label="Plan display">
          <TabsTrigger value="raw">JSON</TabsTrigger>
        </TabsList>
        <TabsContent className="min-h-0 flex-1 overflow-auto" value="raw">
          <p className="px-4 pt-3 text-xs text-muted-foreground">
            Unrecognized plan. Raw output preserved.
          </p>
          <RawPlan rawPlan={rawPlan} />
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <PlanExplorer
      analyze={analyze}
      key={rawPlan}
      plan={plan}
      rawPlan={rawPlan}
    />
  );
};

export { ExplainPlanView };
