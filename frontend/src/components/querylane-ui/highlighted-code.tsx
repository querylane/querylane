import { type CSSProperties, Fragment } from "react";
import { codeToTokensWithThemes, createShikiPrimitive } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { PlaintextCode } from "./plaintext-code";
import { getHighlightTokens } from "./syntax-highlight-cache";
import { canHighlightSource } from "./syntax-highlight-policy";

type HighlighterOptions = Parameters<typeof createShikiPrimitive>[0];
interface HighlightConfig {
  highlighter?: ReturnType<typeof createShikiPrimitive>;
  initializationFailed?: boolean;
  language: "sql" | "bash";
  options: Pick<HighlighterOptions, "langs" | "themes">;
  themes: { dark: string; light: string };
}

const STARTUP_PROBE_SOURCE: Record<"bash" | "sql", string> = {
  bash: "echo 1",
  sql: "SELECT 1",
};

function initializeHighlighter(config: HighlightConfig) {
  const candidate = createShikiPrimitive({
    ...config.options,
    engine: createJavaScriptRegexEngine(),
  });
  // Probe scanner compilation once with a fixed safe snippet before publishing
  // the primitive so lazy engine/grammar startup failures latch immediately.
  codeToTokensWithThemes(candidate, STARTUP_PROBE_SOURCE[config.language], {
    lang: config.language,
    themes: config.themes,
    tokenizeTimeLimit: 200,
  });
  config.highlighter = candidate;
  return candidate;
}

function highlight(
  config: HighlightConfig,
  source: string,
  newlines: RegExpMatchArray | null
) {
  if (config.initializationFailed === true) {
    return { failed: true, lines: null };
  }
  return getHighlightTokens({
    language: config.language,
    newlines,
    source,
    tokenize: () => {
      let { highlighter } = config;
      if (!highlighter) {
        try {
          highlighter = initializeHighlighter(config);
        } catch (error) {
          config.initializationFailed = true;
          throw error;
        }
      }
      return codeToTokensWithThemes(highlighter, source, {
        lang: config.language,
        themes: config.themes,
        tokenizeTimeLimit: 200,
      });
    },
  });
}

interface HighlightedCodeProps {
  config: HighlightConfig;
  showNotice?: boolean;
  source: string;
  tokenClassName: string | undefined;
}

type TokenStyle = CSSProperties &
  Record<`--querylane-${string}`, string | undefined>;

interface RenderLinesInput {
  language: "sql" | "bash";
  lines: NonNullable<ReturnType<typeof getHighlightTokens>["lines"]>;
  newlines: RegExpMatchArray | null;
  tokenClassName: string | undefined;
}

function renderLines({
  language,
  lines,
  newlines,
  tokenClassName,
}: RenderLinesInput) {
  return lines.map((line, index) => (
    <Fragment key={line.key}>
      {line.tokens.map((token) => (
        <span
          className={tokenClassName}
          data-shiki-token=""
          key={token.key}
          style={
            language === "sql"
              ? ({
                  "--querylane-sql-token-dark": token.dark,
                  "--querylane-sql-token-light": token.light,
                } satisfies TokenStyle)
              : ({
                  "--querylane-bash-token-dark": token.dark,
                  "--querylane-bash-token-light": token.light,
                } satisfies TokenStyle)
          }
        >
          {token.content}
        </span>
      ))}
      {newlines?.[index]}
    </Fragment>
  ));
}

/** Share token DOM construction without importing either optional grammar. */
export function HighlightedCode({
  config,
  showNotice = true,
  source,
  tokenClassName,
}: HighlightedCodeProps) {
  const { language } = config;
  if (!canHighlightSource(source)) {
    return <PlaintextCode language={language} source={source} />;
  }
  const newlines = source.match(/\r?\n/gu);
  const highlighted = highlight(config, source, newlines);
  if (!highlighted.lines) {
    return (
      <PlaintextCode
        failed={highlighted.failed}
        language={language}
        showNotice={showNotice}
        source={source}
      />
    );
  }
  return (
    <code
      className={language === "sql" ? "language-sql" : "language-bash"}
      data-language={language}
      data-syntax-highlighter="shiki"
    >
      {renderLines({
        language,
        lines: highlighted.lines,
        newlines,
        tokenClassName,
      })}
    </code>
  );
}
