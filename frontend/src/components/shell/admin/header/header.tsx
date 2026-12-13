import { SidebarTrigger } from "@/components/querylane-ui/sidebar/controls";
import { PageBreadcrumb } from "@/components/shell/admin/header/breadcrumb/page";
import { DatabaseSelector } from "@/components/shell/admin/header/database-selector";
import { AdminHeaderActions } from "@/components/shell/admin/header/header-actions";
import { InstanceSelector } from "@/components/shell/admin/header/instance-selector";
import { env } from "@/env";
import { useGithubRepoStarsQuery } from "@/hooks/api/github";
import { useDb } from "@/lib/database/context-state";
import { cn } from "@/lib/utils";
import { isNonEmptyString } from "@/lib/value-guards";
import { useTheme } from "@/theme/context";

export function AdminHeader() {
  const {
    instances,
    selectedInstance,
    databases,
    selectedDatabase,
    queryStates,
    navigateToInstance,
    navigateToDatabase,
  } = useDb();

  const { resolvedTheme, setTheme } = useTheme();
  const githubRepo = env.PUBLIC_GITHUB_REPO?.trim();
  const { data: starsResult } = useGithubRepoStarsQuery(githubRepo);
  const stars = starsResult ?? null;

  const githubUrl = isNonEmptyString(githubRepo)
    ? `https://github.com/${githubRepo}`
    : "https://github.com/querylane/querylane";

  return (
    <header className="z-20 flex h-12 shrink-0 items-center gap-1 overflow-hidden border-b border-border bg-background px-2 sm:gap-2 sm:px-3 lg:gap-3 lg:px-4">
      <SidebarTrigger
        aria-label="Open navigation menu"
        className="shrink-0 lg:hidden"
      />

      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden sm:gap-2"
      >
        <div
          className={cn("min-w-0", selectedDatabase ? "hidden lg:block" : "")}
        >
          <InstanceSelector
            instances={instances}
            navigateToInstance={navigateToInstance}
            queryState={queryStates.instances}
            selectedInstance={selectedInstance}
          />
        </div>

        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <DatabaseSelector
            databases={databases}
            hideLeadingSeparatorOnMobile={Boolean(selectedDatabase)}
            navigateToDatabase={navigateToDatabase}
            queryState={queryStates.databases}
            selectedDatabase={selectedDatabase}
            selectedInstance={selectedInstance}
          />
        </div>
        <PageBreadcrumb />
      </nav>

      <AdminHeaderActions
        githubUrl={githubUrl}
        resolvedTheme={resolvedTheme}
        setTheme={setTheme}
        stars={stars}
      />
    </header>
  );
}
