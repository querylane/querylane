import { timestampDate } from "@bufbuild/protobuf/wkt";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

function quoteIdentifier(name: string) {
  return `"${name.replaceAll('"', '""')}"`;
}

function roleAttributeOptions(attributes: Role["attributes"]) {
  const options: string[] = [
    attributes?.canLogin === true ? "LOGIN" : "NOLOGIN",
  ];

  const flags: [boolean, string][] = [
    [Boolean(attributes?.isSuperuser), "SUPERUSER"],
    [Boolean(attributes?.canCreateDatabase), "CREATEDB"],
    [Boolean(attributes?.canCreateRole), "CREATEROLE"],
    [Boolean(attributes?.canReplicate), "REPLICATION"],
    [Boolean(attributes?.bypassesRls), "BYPASSRLS"],
  ];

  for (const [enabled, keyword] of flags) {
    if (enabled) {
      options.push(keyword);
    }
  }

  options.push(
    attributes?.inheritsByDefault === true ? "INHERIT" : "NOINHERIT"
  );

  if (attributes && attributes.connectionLimit >= 0) {
    options.push(`CONNECTION LIMIT ${attributes.connectionLimit}`);
  }

  if (attributes?.validUntil) {
    options.push(
      `VALID UNTIL '${timestampDate(attributes.validUntil).toISOString()}'`
    );
  }

  return options;
}

function membershipGrantStatements(
  memberships: Role["memberOf"],
  name: string
) {
  return memberships.map((membership) => {
    const grantOptions: string[] = [];

    if (membership.adminOption) {
      grantOptions.push("ADMIN OPTION");
    }

    grantOptions.push(
      `INHERIT ${membership.inheritOption ? "TRUE" : "FALSE"}`,
      `SET ${membership.setOption ? "TRUE" : "FALSE"}`
    );

    return `GRANT ${quoteIdentifier(membership.roleName)} TO ${name} WITH ${grantOptions.join(", ")};`;
  });
}

function configParameterStatements(
  attributes: Role["attributes"],
  name: string
) {
  const statements: string[] = [];
  const parameters = attributes?.configParameters ?? [];

  for (const parameter of parameters) {
    const separator = parameter.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const key = parameter.slice(0, separator);
    const value = parameter.slice(separator + 1);

    statements.push(
      `ALTER ROLE ${name} SET ${key} = '${value.replaceAll("'", "''")}';`
    );
  }

  return statements;
}

export function buildRoleSql(role: Role) {
  const name = quoteIdentifier(role.roleName);
  const options = roleAttributeOptions(role.attributes);

  return [
    `CREATE ROLE ${name} WITH ${options.join(" ")};`,
    ...membershipGrantStatements(role.memberOf, name),
    ...configParameterStatements(role.attributes, name),
  ].join("\n");
}
