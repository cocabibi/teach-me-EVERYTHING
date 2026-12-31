import type { BoardLine, Concept } from "@shared/types";

// Keep signs, exponents, units and decimal points. Skip unsupported notation.
export function keyboardLine(raw: string) {
  return raw
    .trim()
    .replace(/^([-*•]\s+|#+\s+|\d+[.)]\s+)/, "")
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_]{2}([^*_]+)[*_]{2}/g, "$1")
    .replace(/\\(?:d?frac)\{([0-9a-z]+)\}\{([0-9a-z]+)\}/gi, "$1/$2")
    .replace(/\\sqrt\{([^{}]+)\}/g, "sqrt($1)")
    .replace(/\\times\b|\\cdot\b|[×·⋅]/g, "*")
    .replace(/÷|\\div\b/g, "/")
    .replace(/\\pi\b|π/g, "pi")
    .replace(/\\leq?\b|≤/g, "<=")
    .replace(/\\geq?\b|≥/g, ">=")
    .replace(/\\to\b|→/g, "->")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\^\{(-?\w+)\}/g, "^$1")
    .replace(/\\(?:left|right)\b/g, "")
    .replace(/\$([^$\n]+)\$/g, "$1")
    .replace(/\x60/g, "")
    .replace(/[−–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function typeable(text: string) {
  return text.length <= 180 && /[\p{L}\p{N}]/u.test(text) && !/[\p{Cc}\\{}]/u.test(text);
}

export function boardLines(c: Concept): BoardLine[] {
  if (c.whiteboard?.length && c.whiteboard.every((l) => typeable(l.text))) return c.whiteboard;
  const lines: BoardLine[] = [];
  const take = (cue: string, raw?: string) => {
    for (const part of raw?.split(/\n+|(?<=[.?])\s+(?=[A-Z])/g) ?? []) {
      const text = keyboardLine(part);
      if (typeable(text) && !lines.some((l) => l.text === text) && lines.length < 4) lines.push({ cue, text });
    }
  };
  take("My reminder", c.studyNote?.personal);
  take("What fixes the last mistake?", c.gap?.solution);
  take("Key idea", c.studyNote?.body);
  if (!lines.length) take("Key idea", c.taught?.at(-1)?.keyIdea);
  if (!lines.length) take("Topic outline", c.summary);
  return lines;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function normalizeDrill(s: string) {
  return s
    .normalize("NFC")
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[×·⋅]/g, "*")
    .replace(/[−–—]/g, "-")
    .replace(/÷/g, "/")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/π/g, "pi")
    .replace(/[.,](?!\p{N})|[。、“”"’‘':;?¿؟،؛]/gu, "")
    .replace(/\s+/gu, "")
    .toLowerCase();
}

export function drillProgress(target: string, input: string) {
  const expected = normalizeDrill(target),
    typed = normalizeDrill(input);
  let n = 0;
  while (n < expected.length && expected[n] === typed[n]) n++;
  let end = 0;
  if (n)
    for (const { index, segment } of segmenter.segment(target)) {
      const next = index + segment.length;
      if (normalizeDrill(target.slice(0, next)).length > n) break;
      end = next;
    }
  return { end, correct: n > 0 && n === expected.length && n === typed.length, mismatch: n < typed.length };
}

export const signature = (lines: BoardLine[]) => JSON.stringify(lines.map((l) => l.text));

export function recordRecall(c: Concept, lines: BoardLine[], independent: boolean, at = Date.now()) {
  const key = signature(lines);
  if (signature(boardLines(c)) !== key) return;
  const previous = c.recall?.signature === key ? c.recall : undefined;
  if (independent && previous?.streak && previous.due > at) return;
  const streak = independent ? Math.min(4, (previous?.streak ?? 0) + 1) : 0;
  c.recall = { signature: key, at, streak, due: at + [10 / 1440, 1, 3, 7, 14][streak] * 86400000 };
  c.updatedAt = at;
}
export function recallDue(c: Concept, now = Date.now()) {
  return !!c.recall && c.recall.due <= now && c.recall.signature === signature(boardLines(c));
}
