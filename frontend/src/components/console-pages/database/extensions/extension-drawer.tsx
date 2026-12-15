import type { PresentedExtension } from "@/components/console-pages/database/extensions/extension-presentation";
import { Badge } from "@/components/ui/content/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/querylane/layout/accordion";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/querylane/overlays/sheet/layout";
import {
  Sheet,
  SheetContent,
} from "@/components/ui/querylane/overlays/sheet/sheet";
import { SqlCodeBlock } from "@/components/ui/querylane/syntax/sql-code-block";

const DrawerStatusHero = ({ extension }: { extension: PresentedExtension }) => {
  if (extension.statusFilter === "installed") {
    const detailLine = [
      extension.schema ? `schema ${extension.schema}` : undefined,
      extension.scopeLabel,
      extension.metaLabel,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <div className="rounded-lg border border-success/30 bg-success/5 p-3">
        <p className="flex items-center gap-2 text-sm font-medium text-positive-700 dark:text-positive-300">
          <span aria-hidden="true" className="size-2 rounded-full bg-success" />
          Installed · {extension.installedVersion || extension.versionLabel}
        </p>
        {detailLine ? (
          <p className="mt-1 text-xs text-muted-foreground">{detailLine}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <span
          aria-hidden="true"
          className="size-2 rounded-full bg-muted-foreground/40"
        />
        Not installed in this database
      </p>
      <SqlCodeBlock sql={extension.installSql} wrap={true} />
      <p className="text-xs text-muted-foreground">
        Requires a superuser connection; Querylane only reads what is there.
      </p>
    </div>
  );
};

const DrawerDetailsList = ({
  extension,
}: {
  extension: PresentedExtension;
}) => (
  <dl className="space-y-1.5">
    {extension.facts.map((fact) => (
      <div
        className="flex items-baseline justify-between gap-4 text-sm"
        key={fact.label}
      >
        <dt className="text-muted-foreground">{fact.label}</dt>
        <dd className="text-right font-mono wrap-break-word">{fact.value}</dd>
      </div>
    ))}
  </dl>
);

const CuratedDrawerSections = ({
  extension,
}: {
  extension: PresentedExtension;
}) => {
  const { curated } = extension;

  if (!curated) {
    return (
      <section className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Details
        </h3>
        <DrawerDetailsList extension={extension} />
      </section>
    );
  }

  return (
    <>
      <section className="space-y-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Try it
          </h3>
          <span className="text-xs text-muted-foreground">
            read-only, safe to run
          </span>
        </div>
        <SqlCodeBlock sql={curated.exampleSql} wrap={true} />
      </section>
      <Accordion defaultValue={["about"]}>
        <AccordionItem value="about">
          <AccordionTrigger presentation="compact">What it is</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              <p className="text-sm leading-relaxed">{curated.about}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {curated.applied}
              </p>
            </div>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="capabilities">
          <AccordionTrigger presentation="compact">
            What it gives you
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-2">
              {curated.provides.map((item) => (
                <p className="text-sm leading-relaxed" key={item.label}>
                  <span className="font-mono text-xs font-medium">
                    {item.label}
                  </span>
                  <span className="text-muted-foreground"> — {item.value}</span>
                </p>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="details">
          <AccordionTrigger presentation="compact">Details</AccordionTrigger>
          <AccordionContent>
            <DrawerDetailsList extension={extension} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </>
  );
};

const ExtensionDrawer = ({
  extension,
  onClose,
}: {
  extension: PresentedExtension | undefined;
  onClose: () => void;
}) => {
  const handleExtensionDrawerOpenChange = (open: boolean) => {
    if (!open) {
      onClose();
    }
  };

  return (
    <Sheet
      onOpenChange={handleExtensionDrawerOpenChange}
      open={extension !== undefined}
    >
      <SheetContent
        className="overflow-hidden"
        presentation="detail"
        side="right"
        width="detail"
      >
        {extension ? (
          <>
            <SheetHeader presentation="inspector">
              <div className="flex min-w-0 items-center gap-2">
                <SheetTitle presentation="identifier">
                  {extension.displayName}
                  <span className="sr-only"> details</span>
                </SheetTitle>
                <Badge variant={extension.badgeVariant}>
                  {extension.statusLabel}
                </Badge>
                <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
                  {extension.versionLabel}
                </span>
              </div>
              <SheetDescription className="text-left">
                {extension.description ||
                  "The server reports no description for this extension."}
              </SheetDescription>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
              <DrawerStatusHero extension={extension} />
              <CuratedDrawerSections extension={extension} />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
};

export { ExtensionDrawer };
