import { Crown, Info, Plus } from "lucide-react";
import {
  PRIV_TONE_CLASS,
  type PrivTone,
} from "@/components/console-pages/role/grants/model/privilege-labels";
import { Button } from "@/components/querylane-ui/buttons/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/querylane-ui/overlays/popover";
import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import { cn } from "@/lib/utils";

const OWNERSHIP_PRIVS: {
  key: string;
  tone: PrivTone;
}[] = [
  { key: "DROP", tone: "destructive" },
  { key: "ALTER", tone: "destructive" },
  { key: "TRUNCATE", tone: "destructive" },
  { key: "SELECT", tone: "read" },
  { key: "INSERT", tone: "write" },
  { key: "UPDATE", tone: "write" },
  { key: "DELETE", tone: "destructive" },
  { key: "GRANT", tone: "create" },
  { key: "REVOKE", tone: "create" },
];

function OwnershipPill({ name, tone }: { name: string; tone: PrivTone }) {
  return (
    <span
      className={cn(
        "inline-flex h-[21px] items-center rounded border px-2 font-mono text-xs font-medium tracking-section",
        PRIV_TONE_CLASS[tone]
      )}
    >
      {name}
    </span>
  );
}

function ImplicitTag() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            className="h-[22px]"
            presentation="ownership"
            size="xs"
            type="button"
            variant="outline"
          />
        }
      >
        implicit
        <Info className="size-2.5 opacity-70" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96" presentation="ownership">
        <div className="flex items-center gap-2">
          <Crown className="size-3.5 text-warning-500 dark:text-warning-400" />
          <span className="font-semibold text-(length:--text-label-lg) text-foreground">
            What ownership grants
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {OWNERSHIP_PRIVS.map((privilege) => (
            <OwnershipPill
              key={privilege.key}
              name={privilege.key}
              tone={privilege.tone}
            />
          ))}
        </div>
        <div className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3 shrink-0" />
          <span>
            Enforced by{" "}
            <span className="font-mono text-foreground/80">relowner</span> /{" "}
            <span className="font-mono text-foreground/80">nspowner</span>, not
            stored in{" "}
            <span className="font-mono text-foreground/80">
              pg_class.relacl
            </span>
            . An owner can give privileges away, take them back, and destroy the
            object, even with no ACL row.
          </span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FutureOwnedNote({
  roleName,
  schemas,
}: {
  roleName: string;
  schemas: string[];
}) {
  return (
    <div className="flex items-start gap-2 rounded-sm border border-l border-permission-500/20 border-l-permission-500/55 bg-permission-500/4 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
      <Plus className="mt-0.5 size-3 shrink-0 text-permission-600 dark:text-permission-300" />
      <span>
        Future-owned:{" "}
        <span className="font-mono text-foreground/80">{roleName}</span> can{" "}
        <span className="font-mono text-foreground/80">CREATE</span> in{" "}
        {schemas.map((schema, index) => (
          <span key={schema}>
            <span className="font-mono text-foreground/80">{schema}</span>
            {index < schemas.length - 1 ? ", " : ""}
          </span>
        ))}
        : anything created there is owned by it.
      </span>
    </div>
  );
}

function CleanupCard({
  count,
  partial,
  roleName,
}: {
  count: number;
  partial: boolean;
  roleName: string;
}) {
  const quoted = `"${roleName.replaceAll('"', '""')}"`;

  const sql = `-- Required before DROP ROLE ${quoted};
REASSIGN OWNED BY ${quoted} TO postgres;
DROP OWNED BY ${quoted};`;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5 px-0.5">
        <span className="text-sm font-semibold text-foreground">
          Before dropping this role
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          {partial
            ? "Available owned objects would block "
            : `${count.toLocaleString()} object${count === 1 ? "" : "s"} would block `}
          <span className="font-mono">DROP ROLE</span>
        </span>
      </div>
      <div className="flex flex-col gap-3 rounded-md border border-negative-500/25 bg-negative-500/4 p-3.5">
        <p className="leading-relaxed text-(length:--text-label-lg) text-foreground/80">
          Postgres refuses <span className="font-mono">DROP ROLE {quoted}</span>{" "}
          while it owns anything. Reassign ownership to another role, then drop
          the leftovers.
        </p>
        <SqlCodeBlock sql={sql} />
        <p className="text-xs text-muted-foreground">
          Or transfer ownership object-by-object:{" "}
          <span className="font-mono text-foreground/75">
            {"ALTER … OWNER TO <new_owner>;"}
          </span>
        </p>
      </div>
    </section>
  );
}

export { CleanupCard, FutureOwnedNote, ImplicitTag };
