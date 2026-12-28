import { Card, CardContent } from "@/components/ui/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/content/card/heading";
import { SqlCodeBlock } from "@/components/ui/querylane/syntax/sql-code-block";

const DefinitionCard = ({ definition }: { definition: string }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>
        <h2>SQL definition</h2>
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

export { DefinitionCard };
