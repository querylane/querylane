import type {
  CuratedExtensionDocs,
  ExtensionScope,
  ExtensionSource,
} from "@/components/console-pages/database/extensions/extension-metadata";
import {
  curatedDocsForExtension,
  extensionDisplayName,
} from "@/components/console-pages/database/extensions/extension-metadata";
import type { ExtensionStatusFilter } from "@/components/console-pages/database/extensions/extension-status";
import { extensionStatusFilterValue } from "@/components/console-pages/database/extensions/extension-status";
import { isNonEmptyString } from "@/lib/value-guards";
import type { Extension } from "@/protogen/querylane/console/v1alpha1/extension_pb";

type ExtensionBadgeVariant = "default" | "outline";

interface PresentedExtension {
  badgeVariant: ExtensionBadgeVariant;
  category: string | undefined;
  curated: CuratedExtensionDocs | undefined;
  defaultVersion: string;
  description: string;
  displayName: string;
  extension: Extension;
  facts: {
    label: string;
    value: string;
  }[];
  installedVersion: string;
  installSql: string;
  key: string;
  metaLabel: string | undefined;
  schema: string;
  scopeLabel: string | undefined;
  searchText: string;
  statusFilter: Exclude<ExtensionStatusFilter, "All">;
  statusLabel: "Available" | "Installed";
  versionLabel: string;
}

const SCOPE_LABELS = {
  cluster: "cluster-wide",
  database: "per database",
  schema: "per schema",
  table: "per table",
} satisfies Record<ExtensionScope, string>;

const SOURCE_LABELS = {
  bundled: "Bundled",
  community: "Community",
  core: "Core contrib",
  postgresql: "PostgreSQL",
  vendor: "Vendor",
} satisfies Record<ExtensionSource, string>;

const VERSION_PREFIX_PATTERN = /^v(?=\d)/iu;

const versionLabel = (version: string) =>
  version.replace(VERSION_PREFIX_PATTERN, "") || "";

const extensionVersionLabel = (extension: Extension) =>
  versionLabel(extension.installedVersion) ||
  versionLabel(extension.defaultVersion) ||
  "\u2014";

const extensionKey = (extension: Extension) =>
  extension.name || extensionDisplayName(extension);

const UNQUOTED_EXTENSION_NAME_PATTERN = /^[a-z_][a-z0-9_]*$/u;

const extensionInstallSql = (displayName: string) => {
  const identifier = UNQUOTED_EXTENSION_NAME_PATTERN.test(displayName)
    ? displayName
    : `"${displayName}"`;

  return `CREATE EXTENSION ${identifier};`;
};

const extensionFacts = (
  extension: Extension,
  curated: CuratedExtensionDocs | undefined
) => {
  const facts: {
    label: string;
    value: string;
  }[] = [];

  const installedVersion = versionLabel(extension.installedVersion);
  const defaultVersion = versionLabel(extension.defaultVersion);

  if (installedVersion) {
    facts.push({ label: "Version", value: installedVersion });
  }

  if (defaultVersion) {
    facts.push({ label: "Latest", value: defaultVersion });
  }

  if (extension.schema) {
    facts.push({ label: "Schema", value: extension.schema });
  }

  if (curated) {
    facts.push(
      { label: "Scope", value: SCOPE_LABELS[curated.scope] },
      { label: "Source", value: SOURCE_LABELS[curated.source] },
      { label: "Requires", value: `PG ${curated.minPostgres}+` }
    );
  }

  return facts;
};

const presentExtension = (extension: Extension) => {
  const displayName = extensionDisplayName(extension);
  const curated = curatedDocsForExtension(extension);

  const description = isNonEmptyString(extension.comment)
    ? extension.comment
    : (curated?.about ?? "");

  const searchText = [
    displayName,
    description,
    curated?.about,
    curated?.applied,
    curated?.category,
    curated?.meta,
    extension.schema,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return {
    badgeVariant: extension.installed ? "default" : "outline",
    category: curated?.category,
    curated,
    defaultVersion: versionLabel(extension.defaultVersion),
    description,
    displayName,
    extension,
    facts: extensionFacts(extension, curated),
    installSql: extensionInstallSql(displayName),
    installedVersion: versionLabel(extension.installedVersion),
    key: extensionKey(extension),
    metaLabel: curated?.meta,
    schema: extension.schema,
    scopeLabel: curated ? SCOPE_LABELS[curated.scope] : undefined,
    searchText,
    statusFilter: extensionStatusFilterValue(extension),
    statusLabel: extension.installed ? "Installed" : "Available",
    versionLabel: extensionVersionLabel(extension),
  } satisfies PresentedExtension;
};

const presentExtensions = (extensions: Extension[]) =>
  extensions.map((value) => presentExtension(value));

export type { PresentedExtension };

export { presentExtensions };
