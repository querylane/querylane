import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import { toSqlRelation } from "@/features/sql-workbench/catalog/relation";
import type {
  CatalogObject,
  CatalogSchema,
} from "@/hooks/api/database/catalog/model";

interface CatalogSchemaNode {
  id: string;
  isSystem: boolean;
  relations: SqlRelation[];
}

const compareRelations = (a: SqlRelation, b: SqlRelation) => {
  if (a.kind !== b.kind) {
    return a.kind === "table" ? -1 : 1;
  }

  return a.name.localeCompare(b.name);
};

const compareSchemas = (a: CatalogSchemaNode, b: CatalogSchemaNode) => {
  if (a.isSystem !== b.isSystem) {
    return a.isSystem ? 1 : -1;
  }

  return a.id.localeCompare(b.id);
};

/** Groups catalog objects under their schemas: user schemas first, tables before views. */
const buildCatalogTree = (
  schemas: readonly CatalogSchema[],
  objects: readonly CatalogObject[]
) => {
  const nodes = new Map<string, CatalogSchemaNode>();

  for (const schema of schemas) {
    nodes.set(schema.schemaId, {
      id: schema.schemaId,
      isSystem: schema.isSystemSchema,
      relations: [],
    });
  }

  for (const object of objects) {
    let node = nodes.get(object.schemaId);

    if (!node) {
      node = { id: object.schemaId, isSystem: object.isSystem, relations: [] };

      nodes.set(object.schemaId, node);
    }

    node.relations.push(toSqlRelation(object));
  }

  const tree = [...nodes.values()];

  for (const node of tree) {
    node.relations = node.relations.toSorted(compareRelations);
  }

  return tree.toSorted(compareSchemas);
};

const matches = (value: string, query: string) =>
  value.toLowerCase().includes(query);

/**
 * Keeps schemas whose name matches (with all their relations) and relations
 * whose bare or qualified name matches. An empty query returns the tree as is.
 */
const filterCatalogTree = (
  tree: readonly CatalogSchemaNode[],
  query: string
) => {
  const normalized = query.trim().toLowerCase();

  if (normalized === "") {
    return [...tree] satisfies CatalogSchemaNode[];
  }

  const filtered: CatalogSchemaNode[] = [];

  for (const node of tree) {
    if (matches(node.id, normalized)) {
      filtered.push(node);

      continue;
    }

    const relations = node.relations.filter(
      (relation) =>
        matches(relation.name, normalized) ||
        matches(`${relation.schema}.${relation.name}`, normalized)
    );

    if (relations.length > 0) {
      filtered.push({ ...node, relations });
    }
  }

  return filtered;
};

export type { CatalogSchemaNode };

export { buildCatalogTree, filterCatalogTree };
