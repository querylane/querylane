import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import { Card, CardContent } from "@/components/ui/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/content/card/heading";

function DefinitionCard({ definition }: { definition: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle aria-level={2} role="heading">
          SQL definition
        </CardTitle>
        <CardDescription>
          Copy-pasteable SQL for recreating the view definition.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {definition ? (
          <SqlCodeBlock sql={definition} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Full SQL definition was not returned for this view.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export { DefinitionCard };
