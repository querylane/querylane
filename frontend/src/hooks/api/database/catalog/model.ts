import type {
  ListSchemasResponse,
  Schema,
} from "@/protogen/querylane/console/v1alpha1/schema_pb";
import type { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";

type ProtoTimestamp = Schema["lastDdlTime"];

export type CatalogSyncMetadata = ListSchemasResponse["syncMetadata"];

export interface CatalogObject {
  comment: string;
  isMaterialized: boolean;
  isPopulated: boolean;
  isSystem: boolean;
  kind: "table" | "view";
  lastDdlTime: ProtoTimestamp;
  /** Full resource name (used for stable keys). */
  name: string;
  /** Bare object name (used for display + explorer deep links). */
  objectId: string;
  owner: string;
  rowCount: bigint;
  schemaId: string;
  sizeBytes: bigint;
  tableType: Table_TableType;
}

export interface CatalogSchema {
  estimatedRows: number;
  isSystemSchema: boolean;
  lastDdlTime: ProtoTimestamp;
  name: string;
  owner: string;
  schemaId: string;
  tableCount: number;
  totalSizeBytes: bigint;
  viewCount: number;
}

export interface CatalogTotals {
  estimatedRows: number;
  schemaCount: number;
  tableCount: number;
  totalSizeBytes: bigint;
  viewCount: number;
}

export interface CatalogCoverage {
  isPartial: boolean;
  objectLimit: number;
  objectsPartial: boolean;
  schemaLimit: number;
  schemasPartial: boolean;
}

export interface DatabaseCatalogResult {
  coverage: CatalogCoverage;
  objects: CatalogObject[];
  schemas: CatalogSchema[];
  syncMetadata: CatalogSyncMetadata;
  totals: CatalogTotals;
}
