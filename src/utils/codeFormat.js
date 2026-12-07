import { useLayoutEffect, useRef, useState } from "react";

// Reward codes look like 1DB8-7941-9F19: 12 letters/digits in groups of 4.
export const CODE_CHARS = 12;

export const cleanCode = (v) =>
  String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_CHARS);

export const formatCode = (raw, trailingDash = false) => {
  const out = (raw.match(/.{1,4}/g) || []).join("-");
  // add the "-" as soon as a group of 4 is complete (not after the last group)
  return trailingDash && raw.length % 4 === 0 && raw.length > 0 && raw.length < CODE_CHARS
    ? `${out}-`
    : out;
};

// position in the formatted text right after the n-th letter/digit
// (while typing, jump over a "-" that directly follows it)
const caretAfter = (formatted, n, skipDash) => {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] !== "-" && ++seen === n) {
      return skipDash && formatted[i + 1] === "-" ? i + 2 : i + 1;
    }
  }
  return formatted.length;
};

/**
 * The code as the API expects it: 12-character codes as XXXX-XXXX-XXXX,
 * older 8-character codes as-is. Returns "" when the length is wrong.
 */
export const toApiCode = (value) => {
  const raw = cleanCode(value);
  if (raw.length === CODE_CHARS) return formatCode(raw);
  if (raw.length === 8) return raw;
  return "";
};

/** Short code label for chips: "•••• 9F19". */
export const maskCode = (code) => `•••• ${cleanCode(code).slice(-4)}`;

/**
 * Controlled reward-code input that adds the dashes while typing, cleans
 * pasted text and keeps the cursor in place.
 * Spread `inputProps` on the <input>; `onEdit` runs on every change.
 */
export const useCodeInput = (onEdit) => {
  const [code, setCode] = useState("");
  const inputRef = useRef(null);
  const caretRef = useRef(null);

  useLayoutEffect(() => {
    if (caretRef.current == null || !inputRef.current) return;
    inputRef.current.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  }, [code]);

  const onChange = (e) => {
    const value = e.target.value;
    const caret = e.target.selectionStart ?? value.length;
    const deleting = value.length < code.length;

    let raw = cleanCode(value);
    let before = cleanCode(value.slice(0, caret)).length;

    // backspace on a "-" alone would change nothing → delete the character before it
    if (deleting && raw === cleanCode(code) && caret < value.length) {
      raw = raw.slice(0, before - 1) + raw.slice(before);
      before -= 1;
    }

    const next = formatCode(raw, !deleting);
    caretRef.current = caretAfter(next, before, !deleting);
    setCode(next);
    onEdit?.();
  };

  return {
    code,
    setCode,
    inputProps: {
      ref: inputRef,
      value: code,
      onChange,
      type: "text",
      placeholder: "XXXX-XXXX-XXXX",
      autoComplete: "off",
      autoCapitalize: "characters",
      spellCheck: false,
    },
  };
};
