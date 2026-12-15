import type { PrimitiveHandle } from "@ui-sdk/react/primitive";
import { usePart } from "@ui-sdk/react/primitive";
import type { MouseEvent } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/buttons/button";
import {
  createAgentDraftSession,
  EMPTY_DRAFT_SESSION,
} from "./agent-draft-session";
import { useAgentDraftStore } from "./agent-draft-state";
import type { instanceDraft } from "./instance-draft";
import { DRAFT_KEYS } from "./instance-draft";
import { DraftRevision, DraftRevisions } from "./revision-picker";

const RECENT_ACTIVITY_COUNT = 10;

const FIELD_NAMES = {
  displayName: "Display name",
  labels: "Labels",
  sslMode: "SSL mode",
  sslNegotiation: "SSL negotiation",
};

const useRevealedOnAgentEdit = (entries: readonly { source: string }[]) => {
  const [revealed, setRevealed] = useState(false);

  if (!revealed && entries.some((entry) => entry.source === "agent")) {
    setRevealed(true);
  }

  return revealed;
};

const AgentDraftPanel = ({
  draft,
}: {
  draft: PrimitiveHandle<typeof instanceDraft>;
}) => {
  const { instance } = draft;
  const anchorRef = useRef<HTMLDivElement>(null);
  const [snapshot, setSnapshot] = useState(EMPTY_DRAFT_SESSION);

  const sessionRef = useRef<ReturnType<typeof createAgentDraftSession> | null>(
    null
  );

  const activity = useAgentDraftStore((state) => state.activity);

  const marker = usePart(
    draft,
    "root",
    {},
    {
      "aria-label": "Instance draft",
      className: "text-sm font-medium",
      ref: anchorRef,
      children: "Draft activity",
    },
    "div"
  );

  const recordInstanceDraft = function recordInstanceDraft() {
    const anchor = anchorRef.current;

    const recording = anchor
      ? createAgentDraftSession(anchor, () => instance.get(), setSnapshot)
      : null;

    sessionRef.current = recording;

    return () => {
      sessionRef.current = null;

      recording?.destroy();
    };
  };

  useLayoutEffect(recordInstanceDraft, [instance]);

  const selectRevision = (value: string) => {
    sessionRef.current?.select(value);
  };

  const previewRevision = async (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      await sessionRef.current?.preview();
    }
  };

  const restoreRevision = async (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      await sessionRef.current?.seek();
    }
  };

  const undoAgentEdits = async (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      await sessionRef.current?.undoAgent();
    }
  };

  const keepDraft = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      sessionRef.current?.keep();
    }
  };

  const revertPreview = async (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      await sessionRef.current?.revert();
    }
  };

  const clearHistory = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      sessionRef.current?.clear();
    }
  };

  const canRestore =
    !(snapshot.busy || draft.state.disabled || snapshot.preview) &&
    snapshot.entries.length > 0;

  const revealed = useRevealedOnAgentEdit(snapshot.entries);

  return (
    <section
      aria-label={revealed ? "Agent draft review" : undefined}
      className={revealed ? "mt-6 space-y-3 rounded-lg border p-4" : "sr-only"}
    >
      {marker}
      {revealed ? (
        <div className="space-y-3" data-agent-hidden={true}>
          <p className="text-xs text-muted-foreground">
            Names, labels, and TLS settings only. Credentials, SQL, rows, and
            saved database changes are never recorded here.
          </p>
          <output className="block text-sm">{snapshot.notice}</output>
          <DraftRevisions
            aria-label="Draft revision"
            first="0"
            onValueChange={selectRevision}
            value={snapshot.selected}
          >
            {[
              { value: "0", label: "Start" },
              ...snapshot.entries.map((entry, index) => ({
                value: String(index + 1),
                label: `${index + 1}: ${FIELD_NAMES[DRAFT_KEYS.find((key) => key === entry.key) ?? "displayName"]} (${entry.source === "agent" ? "Agent" : "You"})`,
              })),
            ].map((revision) => (
              <DraftRevision
                disabled={snapshot.busy || snapshot.preview}
                key={revision.value}
                value={revision.value}
              >
                {revision.label}
              </DraftRevision>
            ))}
          </DraftRevisions>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!canRestore}
              onClick={previewRevision}
              size="sm"
              type="button"
              variant="outline"
            >
              Preview revision
            </Button>
            <Button
              disabled={!canRestore}
              onClick={restoreRevision}
              size="sm"
              type="button"
              variant="outline"
            >
              Restore revision
            </Button>
            <Button
              disabled={
                !(
                  canRestore &&
                  snapshot.entries.some(
                    (entry) =>
                      entry.source === "agent" && entry.reverted !== true
                  )
                )
              }
              onClick={undoAgentEdits}
              size="sm"
              type="button"
              variant="outline"
            >
              Undo agent edits
            </Button>
            <Button
              disabled={
                snapshot.busy || draft.state.disabled || !snapshot.preview
              }
              onClick={keepDraft}
              size="sm"
              type="button"
              variant="outline"
            >
              Keep current draft
            </Button>
            <Button
              disabled={
                snapshot.busy || draft.state.disabled || !snapshot.preview
              }
              onClick={revertPreview}
              size="sm"
              type="button"
              variant="outline"
            >
              Revert preview
            </Button>
            <Button
              disabled={
                snapshot.busy ||
                snapshot.preview ||
                snapshot.entries.length === 0
              }
              onClick={clearHistory}
              size="sm"
              type="button"
              variant="ghost"
            >
              Clear draft history
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {activity.length} recent UI changes observed in this tab (provenance
            only; no field values).
          </p>
          <details className="text-xs text-muted-foreground">
            <summary>Recent UI activity</summary>
            <ol className="mt-2 space-y-1 [overflow-wrap:anywhere]">
              {activity.slice(-RECENT_ACTIVITY_COUNT).map((entry) => (
                <li key={entry.id}>
                  {entry.source}: {entry.label} · {entry.key} · {entry.reason}
                </li>
              ))}
            </ol>
          </details>
        </div>
      ) : null}
    </section>
  );
};

export { AgentDraftPanel };
