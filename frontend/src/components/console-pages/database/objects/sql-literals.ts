const toSqlTextLiteral = (value: string) =>
  `'${value.replaceAll("\u0000", "").replaceAll("'", "''")}'`;

const toLikeContainsLiteral = (value: string) => {
  const pattern = value
    .replaceAll("\u0000", "")
    .replaceAll(/[\\%_]/gu, (match) => `\\${match}`)
    .replaceAll("'", "''");

  return `'%${pattern}%' ESCAPE '\\'`;
};

export { toLikeContainsLiteral, toSqlTextLiteral };
