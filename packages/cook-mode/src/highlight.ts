export interface TextSegment {
  text: string;
  highlighted: boolean;
}

const LETTER = /[A-Za-zÅÄÖåäöÉéÈèÜü]/;
const SUFFIXES =
  "arna|erna|orna|ena|rna|na|en|et|ar|er|or|n|t";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pattern for an ingredient name including common Swedish inflections. */
function inflectedPattern(name: string): string {
  const lower = name.toLowerCase();
  // "klyfta" -> klyftan/klyftor, "timjan" etc. keep their full form
  if (lower.length > 3 && lower.endsWith("a")) {
    return `${escapeRegExp(lower.slice(0, -1))}(?:a|an|or|orna)`;
  }
  return `${escapeRegExp(lower)}(?:${SUFFIXES})?`;
}

/** Split step text into plain and highlighted segments for the given names. */
export function highlightIngredients(
  text: string,
  names: string[]
): TextSegment[] {
  const unique = [...new Set(names.map((n) => n.trim()))]
    .filter((n) => n.length >= 2)
    .sort((a, b) => b.length - a.length);
  if (unique.length === 0) return [{ text, highlighted: false }];

  const pattern = new RegExp(
    `(?:${unique.map(inflectedPattern).join("|")})(?![A-Za-zÅÄÖåäöÉéÈèÜü])`,
    "gi"
  );

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const previous = text[match.index - 1];
    // Only match at the start of a word, so "ägg" never matches in "lägg".
    if (previous !== undefined && LETTER.test(previous)) continue;
    if (match.index > cursor) {
      segments.push({ text: text.slice(cursor, match.index), highlighted: false });
    }
    segments.push({ text: match[0], highlighted: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlighted: false });
  }
  return segments;
}
