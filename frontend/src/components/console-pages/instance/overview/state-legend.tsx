import { CONNECTION_STATES } from "@/components/console-pages/instance/overview/connection-metrics";
import { cn } from "@/lib/utils";

function Swatch({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2 shrink-0 rounded-control-xs",
        className
      )}
    />
  );
}

function StateLegend({ visible }: { visible: ReadonlySet<string> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {CONNECTION_STATES.map((state) =>
        visible.has(state.key) ? (
          <span className="flex items-center gap-1.5" key={state.key}>
            <Swatch className={state.className} />
            {state.short}
          </span>
        ) : null
      )}
    </div>
  );
}

export { StateLegend, Swatch };
