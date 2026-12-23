import type { AdminPageId } from "@/lib/admin/scope";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const pages: Record<AdminPageId, Permission> = {
  "instance.overview": Permission.INSTANCES_READ,
  "instance.activity": Permission.ACTIVITY_READ,
  "instance.roles": Permission.ROLES_READ,
  "instance.configuration": Permission.INSTANCES_CONNECTION_READ,
  "database.overview": Permission.CATALOG_READ,
  "database.explorer": Permission.CATALOG_READ,
  "database.extensions": Permission.EXTENSIONS_READ,
  "database.sql": Permission.SQL_QUERY,
  "database.workbench": Permission.SQL_QUERY,
};

/** Sentence subjects for unavailable-page explanations. */
const pageFeatures: Record<AdminPageId, string> = {
  "instance.overview": "The instance overview",
  "instance.activity": "Instance activity",
  "instance.roles": "Browsing roles",
  "instance.configuration": "Viewing the connection configuration",
  "database.overview": "The database overview",
  "database.explorer": "The data explorer",
  "database.extensions": "Browsing extensions",
  "database.sql": "Running SQL",
  "database.workbench": "Running SQL",
};

export { pageFeatures, pages };
