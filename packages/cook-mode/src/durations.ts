import { parseQuantity } from "@matrummet/types/quantity-utils";

export interface DurationMatch {
  /** Seconds to count down. For ranges ("6–7 minuter") this is the lower bound. */
  seconds: number;
  /** Cooking verb found before the duration in the same sentence, e.g. "Sjud". */
  verb: string | null;
  /** The matched text, e.g. "6–7 minuter". */
  text: string;
  index: number;
}

const NUMBER_WORDS: Record<string, number> = {
  en: 1,
  ett: 1,
  två: 2,
  tre: 3,
  fyra: 4,
  fem: 5,
  sex: 6,
  sju: 7,
  åtta: 8,
  nio: 9,
  tio: 10,
  tolv: 12,
  femton: 15,
  tjugo: 20,
  trettio: 30,
  fyrtio: 40,
  fyrtiofem: 45,
  femtio: 50,
  sextio: 60,
};

const LETTER = "A-Za-zÅÄÖåäöÉéÈèÜü";
// Longest first, so "fyrtiofem" is not read as "fyrtio".
const WORDS = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
const NUMBER = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s?[½⅓⅔¼¾]?|[½⅓⅔¼¾]|${WORDS})`;
const HOURS = "(?:timmar|timme|tim|h)";
const MINUTES = "(?:minuterna|minuter|minut|min)";
const SECONDS = "(?:sekunder|sekund|sek)";
const UNIT = `(?:${HOURS}|${MINUTES}|${SECONDS})`;
const RANGE = "(?:\\s*[-–—]\\s*|\\s+(?:till|à|eller)\\s+)";
const END = `(?![${LETTER}0-9])`;

const DURATION = new RegExp(
  [
    // "en och en halv timme"
    `(?<oneAndHalf>en och en halv timme)${END}`,
    // "en halv timme", "en halvtimme", "halvtimme"
    `(?<half>(?:en\\s+)?halv\\s?timme)${END}`,
    // "tre kvart", "en kvart"
    `(?<quarters>tre kvart|(?:en\\s+)?kvart)${END}`,
    // "1 timme och 30 minuter"
    `(?<h>${NUMBER})\\s*${HOURS}\\.?\\s*(?:och\\s+)?(?<m>${NUMBER})\\s*${MINUTES}${END}`,
    // "6–7 minuter", "ca 10 min"
    `(?<from>${NUMBER})(?:${RANGE}${NUMBER})?\\s*(?<unit>${UNIT})${END}`,
  ].join("|"),
  "gi"
);

const VERBS =
  "koka|kok|sjud|sjuda|puttra|stek|steka|bryn|bryna|fräs|fräsa|grädda|gratinera|rosta|baka|grilla|woka|vila|jäs|jäsa|marinera|svalna|kyl|frys|ångkoka|rör|vispa|knåda|blötlägg|dra|stå|ugnsbaka|tillaga|värm";
const VERB = new RegExp(`(?:^|[^${LETTER}])(${VERBS})(?=$|[^${LETTER}])`, "gi");

function toNumber(raw: string): number | null {
  const word = NUMBER_WORDS[raw.trim().toLowerCase()];
  return word ?? parseQuantity(raw);
}

function secondsPerUnit(unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.startsWith("t") || lower === "h") return 3600;
  return lower.startsWith("m") ? 60 : 1;
}

function isLetterOrDigit(char: string | undefined): boolean {
  return char !== undefined && new RegExp(`[${LETTER}0-9]`).test(char);
}

function findVerb(text: string, before: number): string | null {
  const sentence = text.slice(0, before).split(/[.!?]\s/).pop() ?? "";
  const last = [...sentence.matchAll(VERB)].pop()?.[1];
  return last ? last[0].toUpperCase() + last.slice(1).toLowerCase() : null;
}

function toSeconds(groups: Record<string, string | undefined>): number | null {
  if (groups.oneAndHalf) return 90 * 60;
  if (groups.half) return 30 * 60;
  if (groups.quarters) {
    return groups.quarters.toLowerCase().startsWith("tre") ? 45 * 60 : 15 * 60;
  }
  if (groups.h && groups.m) {
    const hours = toNumber(groups.h);
    const minutes = toNumber(groups.m);
    return hours === null || minutes === null
      ? null
      : hours * 3600 + minutes * 60;
  }
  if (groups.from && groups.unit) {
    const amount = toNumber(groups.from);
    return amount === null ? null : amount * secondsPerUnit(groups.unit);
  }
  return null;
}

/**
 * Find durations in a Swedish recipe step.
 *
 * Ranges use the lower bound, so the timer rings while there is still time to
 * check the food. Vague phrases ("några minuter") are ignored.
 */
export function findDurations(text: string): DurationMatch[] {
  const matches: DurationMatch[] = [];

  for (const match of text.matchAll(DURATION)) {
    // Manual word-start check: lookbehind is avoided for JS engine portability.
    if (isLetterOrDigit(text[match.index - 1])) continue;
    const seconds = toSeconds(match.groups ?? {});
    if (!seconds || seconds <= 0) continue;
    matches.push({
      seconds: Math.round(seconds),
      verb: findVerb(text, match.index),
      text: match[0],
      index: match.index,
    });
  }

  return matches;
}

/** Format seconds as "9:05" or "1:02:30". */
export function formatClock(totalSeconds: number): string {
  const total = Math.max(0, totalSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
