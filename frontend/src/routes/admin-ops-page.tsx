import { AccessDenied, Can } from "@/components/access/permission-gate";
import { BuildInfoSection } from "@/components/admin-ops/build-info-section";
import { CatalogSyncSection } from "@/components/admin-ops/catalog-sync-section";
import { JobQueueSection } from "@/components/admin-ops/job-queue-section";
import { ReplicasSection } from "@/components/admin-ops/replicas-section";
import { StorageSection } from "@/components/admin-ops/storage-section";
import { PageHeader } from "@/components/console-pages/layout/console-layout";
import { DatabaseLayout } from "@/components/shell/database-layout";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

/**
 * Operations page content for querylane's own backend: replicas, the runner
 * job queue, catalog sync state, metrics storage, and build info. Rendered
 * both at /admin (no instance selected) and /instances/$instanceId/admin
 * (keeps the instance context and sidebar). Both routes require admin.read.
 */
export function AdminOpsSections() {
  return (
    <Can
      fallback={
        <AccessDenied
          feature="The admin panel"
          permission={Permission.ADMIN_READ}
        />
      }
      permission={Permission.ADMIN_READ}
    >
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <PageHeader
          description="Operational state of the querylane backend itself: replicas, background job scheduling, catalog sync, and metrics storage."
          eyebrow="System"
          title="Admin"
        />
        <ReplicasSection />
        <JobQueueSection />
        <CatalogSyncSection />
        <StorageSection />
        <BuildInfoSection />
      </div>
    </Can>
  );
}

/** Top-level /admin route: provides its own app shell (no instance in URL). */
export function AdminOpsRoutePage() {
  return (
    <DatabaseLayout>
      <AdminOpsSections />
    </DatabaseLayout>
  );
}
