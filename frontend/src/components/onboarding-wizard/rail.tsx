import { Sparkles, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { getRailDoneCount } from "@/components/onboarding-wizard/shared/progress/rail-state";
import { Spinner } from "@/components/ui/feedback/spinner";
import { cn } from "@/lib/utils";
import { useOnboardingWizardStore } from "@/stores/onboarding-wizard-store";
import styles from "./wizard-content.module.css";

const PLACEHOLDER_CARD_IDS = ["queries", "history", "connections"] as const;

const PROGRESS_RAIL_CARDS = [
  {
    description: "Metadata ready",
    key: "schema",
    label: "Schema",
  },
  {
    description: "Metadata ready",
    key: "tables",
    label: "Tables",
  },
  {
    description: "Metadata ready",
    key: "indexes",
    label: "Indexes",
  },
  {
    description: "Configuration written",
    key: "config",
    label: "Config",
  },
] as const;

function RailSurface({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative isolate flex min-h-[240px] w-full max-w-[300px] items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-white/3 px-5 py-6 shadow-(--shadow-onboarding-panel)"
      data-onboarding-rail-visual=""
    >
      <div className={cn("absolute inset-0", styles["railGlow"])} />
      {children}
    </div>
  );
}

function SelectionRail() {
  return (
    <RailSurface>
      <div className="relative flex w-full max-w-[320px] flex-col items-center gap-5">
        <div className="relative h-[220px] w-full">
          <div className="absolute top-0 left-6 h-20 w-[76%] rounded-card border border-white/14 bg-white/8 backdrop-blur-md" />
          <div className="absolute top-16 left-0 h-32 w-full rounded-3xl border border-white/14 bg-white/8 p-5 backdrop-blur-md">
            <div className="mb-4 h-3.5 w-28 rounded-full bg-onboarding-accent" />
            <div className="grid grid-cols-3 gap-4">
              {PLACEHOLDER_CARD_IDS.map((cardId) => (
                <div
                  className="h-20 rounded-2xl border border-white/8 bg-white/6"
                  key={cardId}
                />
              ))}
            </div>
          </div>
          <div className="absolute bottom-0 left-0 h-20 w-full rounded-card border border-white/14 bg-white/8 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-3.5">
              <div className="size-10 rounded-panel-sm bg-onboarding-primary-hover" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/3 rounded-full bg-white/18" />
                <div className="h-2.5 w-1/2 rounded-full bg-white/12" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </RailSurface>
  );
}

function ConfigRail({ compact = false }: { compact?: boolean }) {
  return (
    <RailSurface>
      <div
        className={cn(
          "relative w-full max-w-[320px] space-y-5",
          compact && "max-w-[300px]"
        )}
        data-testid="onboarding-config-rail"
      >
        <div className="mx-auto w-[82%] rounded-dialog-sm border border-white/14 bg-white/8 px-5 py-4 backdrop-blur-md">
          <div className="mb-3 flex items-center gap-2.5 text-white/56">
            <Sparkles className="size-4 text-info-300" />
            <span className="font-mono text-xs">config.yaml</span>
          </div>
          <div className="space-y-2 font-mono text-xs leading-5">
            <div className="text-highlight-300">database:</div>
            <div className="text-info-300">
              {" "}
              host: <span className="text-white">localhost</span>
            </div>
            <div className="text-info-300">
              {" "}
              port: <span className="text-warning-200">5432</span>
            </div>
            <div className="text-info-300">
              {" "}
              database: <span className="text-warning-200">querylane</span>
            </div>
            <div className="text-info-300">
              {" "}
              ssl_mode: <span className="text-white">disable</span>
            </div>
          </div>
        </div>
        <div className="mx-auto w-[88%] rounded-dialog-sm border border-white/14 bg-white/8 p-4 backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-positive-500/16 text-positive-200">
              <Workflow className="size-4.5" />
            </div>
            <div className="space-y-0.5">
              <div className="text-base font-medium text-white">
                Metadata setup
              </div>
              <div className="text-xs text-white/52">
                Schema, migrations, configuration
              </div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-white/8 bg-white/5 p-3 text-center">
              <div className="text-xl font-semibold text-white">4</div>
              <div className="text-xs text-white/45">steps</div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/5 p-3 text-center">
              <div className="text-xl font-semibold text-white">OK</div>
              <div className="text-xs text-white/45">status</div>
            </div>
          </div>
        </div>
      </div>
    </RailSurface>
  );
}

function ProgressRail({ success = false }: { success?: boolean }) {
  const progressEvents = useOnboardingWizardStore(
    (state) => state.progressEvents
  );

  const doneCount = getRailDoneCount(
    progressEvents,
    PROGRESS_RAIL_CARDS.length,
    success
  );

  return (
    <RailSurface>
      <div className="w-full max-w-[320px] space-y-5">
        <div className="mx-auto flex h-24 w-[82%] items-center justify-center rounded-card border border-white/14 bg-white/8 backdrop-blur-md">
          <div
            className={cn(
              "flex size-14 items-center justify-center rounded-card-sm",
              success
                ? "bg-positive-500/18 text-positive-200"
                : "bg-onboarding-primary text-info-300"
            )}
          >
            {success ? (
              <Sparkles className="size-6" />
            ) : (
              <Spinner className="size-6" />
            )}
          </div>
        </div>
        <div className="space-y-3">
          {PROGRESS_RAIL_CARDS.map((card, index) => {
            const isDone = index < doneCount;

            return (
              <div
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5"
                key={card.key}
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-white">
                    {card.label}
                  </div>
                  <div className="text-xs text-white/45">
                    {card.description}
                  </div>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    isDone
                      ? "bg-positive-500/15 text-positive-200"
                      : "bg-white/6 text-white/55"
                  )}
                >
                  {isDone ? "done" : "pending"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </RailSurface>
  );
}

export { ConfigRail, ProgressRail, SelectionRail };
