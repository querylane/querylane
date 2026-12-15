const NO_SPACE_BEFORE = new Set(["(", ",", ".", " ", "\n", "\t", "\r", ""]);

const IDENTIFIER_CHAR = /[\p{L}\p{N}_$"]/u;

/**
 * Pads an inserted name with spaces where it would otherwise fuse with the
 * token before or after the cursor.
 */
const padInsertion = (charBefore: string, text: string, charAfter = "") => {
  const before = NO_SPACE_BEFORE.has(charBefore) ? "" : " ";
  const after = IDENTIFIER_CHAR.test(charAfter) ? " " : "";

  return `${before}${text}${after}`;
};

export { padInsertion };
