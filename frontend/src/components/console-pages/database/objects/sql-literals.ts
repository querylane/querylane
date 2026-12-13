function toSqlTextLiteral(value: string) {
  return `'${value.replaceAll("\u0000", "").replaceAll("'", "''")}'`;
}

function toLikeContainsLiteral(value: string) {
  const pattern = value
    .replaceAll("\u0000", "")
    .replaceAll(/[\\%_]/gu, (match) => `\\${match}`)
    .replaceAll("'", "''");

  return `'%${pattern}%' ESCAPE '\\'`;
}

export { toLikeContainsLiteral, toSqlTextLiteral };
