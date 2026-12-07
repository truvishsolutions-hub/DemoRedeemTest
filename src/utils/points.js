/**
 * Splits terms & conditions text into clean numbered points, the same way
 * "How to redeem" is split: one point per line, sentence, semicolon or comma.
 */
export const toTermPoints = (text) =>
  String(text || "")
    .split(/\r?\n|;|,|(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) =>
      s
        .trim()
        .replace(/^[-•*\d.)\s]+/, "")
        .replace(/^(and|or)\s+/i, "")
        .replace(/[.;]+$/, "")
    )
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
