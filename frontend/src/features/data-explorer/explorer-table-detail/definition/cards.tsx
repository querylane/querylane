import { Layers } from "lucide-react";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardDescription,
  CardHeader,
} from "@/components/querylane-ui/content/card/heading";
import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import type { DefinitionSection } from "@/features/data-explorer/explorer-table-detail/definition/model";

function DefinitionSectionCard({ section }: { section: DefinitionSection }) {
  return (
    <Card className="min-w-0" presentation="flush" size="sm">
      <CardHeader presentation="definition">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          {section.title}
        </h2>
        <CardDescription presentation="identifier">
          {section.detail}
        </CardDescription>
      </CardHeader>
      {section.kind === "code" ? (
        <SqlCodeBlock presentation="definition" sql={section.content} />
      ) : (
        <CardContent presentation="definition-description">
          {section.content}
        </CardContent>
      )}
    </Card>
  );
}

function ReferencedTablesCard({ references }: { references: string[] }) {
  return (
    <Card className="min-w-0" presentation="flush" size="sm">
      <CardHeader
        presentation={
          references.length > 0 ? "definition-separated" : "definition-plain"
        }
      >
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Layers aria-hidden="true" className="size-4 text-muted-foreground" />
          Referenced tables
        </h2>
        <CardDescription>
          {references.length > 0
            ? `${references.length.toLocaleString()} outbound ${references.length === 1 ? "reference" : "references"}`
            : "No referenced tables"}
        </CardDescription>
      </CardHeader>
      {references.length > 0 ? (
        <CardContent presentation="compact">
          <ul className="space-y-1">
            {references.map((reference) => (
              <li className="font-mono text-xs" key={reference}>
                {reference}
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}

export { DefinitionSectionCard, ReferencedTablesCard };
