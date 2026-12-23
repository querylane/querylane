"use client";

import sql from "@shikijs/langs/sql";
import githubDark from "@shikijs/themes/github-dark";
import githubLight from "@shikijs/themes/github-light-high-contrast";
import type { CSSProperties } from "react";
import type { ThemedTokenWithVariants } from "shiki";
import { codeToTokensWithThemes, createShikiPrimitive } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { keyedTokenLines } from "./keyed-token-lines";
import styles from "./sql-content.module.css";

const { token: tokenClass } = styles;

interface SqlSyntaxHighlightProps {
  sql: string;
}

type ShikiTokenStyle = CSSProperties & {
  "--querylane-sql-token-dark"?: string | undefined;
  "--querylane-sql-token-light"?: string | undefined;
};

let sqlHighlighter: ReturnType<typeof createShikiPrimitive> | undefined;

const SQL_THEMES = {
  dark: "github-dark",
  light: "github-light-high-contrast",
} as const;

const MAX_CACHED_SQL_QUERIES = 500;
const SQL_TOKEN_CACHE = new Map<string, ThemedTokenWithVariants[][]>();

const highlightSql = (sqlText: string) => {
  const cachedTokenLines = SQL_TOKEN_CACHE.get(sqlText);

  if (cachedTokenLines) {
    return cachedTokenLines;
  }

  sqlHighlighter ??= createShikiPrimitive({
    engine: createJavaScriptRegexEngine(),
    langs: [sql],
    themes: [githubLight, githubDark],
  });

  const tokenLines = codeToTokensWithThemes(sqlHighlighter, sqlText, {
    lang: "sql",
    themes: SQL_THEMES,
    tokenizeTimeLimit: 200,
  });

  if (SQL_TOKEN_CACHE.size >= MAX_CACHED_SQL_QUERIES) {
    const oldestSqlText = SQL_TOKEN_CACHE.keys().next().value;

    if (oldestSqlText !== undefined) {
      SQL_TOKEN_CACHE.delete(oldestSqlText);
    }
  }

  SQL_TOKEN_CACHE.set(sqlText, tokenLines);

  return tokenLines;
};

/** Multiline SQL needs preserved whitespace; nowrap containers support single-line SQL. */
export const SqlSyntaxHighlight = ({
  sql: sqlText,
}: SqlSyntaxHighlightProps) => {
  const tokenLines = keyedTokenLines(highlightSql(sqlText));

  return (
    <code data-language="sql" data-syntax-highlighter="shiki">
      {tokenLines.map((line) => (
        <span data-shiki-line="" key={line.key}>
          {line.tokens.map(({ key, token }) => {
            const variants: Partial<ThemedTokenWithVariants["variants"]> =
              token.variants;

            const { dark, light } = variants;

            return (
              <span
                className={tokenClass}
                data-shiki-token=""
                key={key}
                style={
                  {
                    "--querylane-sql-token-dark": dark?.color,
                    "--querylane-sql-token-light": light?.color,
                  } satisfies ShikiTokenStyle
                }
              >
                {token.content}
              </span>
            );
          })}
          {line.trailingNewline ? "\n" : null}
        </span>
      ))}
    </code>
  );
};
