import { describe, expect, it } from "vitest";
import {
  buildCookSteps,
  dueTimers,
  findDurations,
  formatClock,
  highlightIngredients,
  orderInstructions,
  remainingMs,
  timersReducer,
} from "../index";

const seconds = (text: string) => findDurations(text).map((d) => d.seconds);

describe("findDurations", () => {
  it.each([
    ["Låt sjuda ca 5 minuter.", [300]],
    ["Fräs ytterligare ca 3 min.", [180]],
    ["Bryn kycklingen cirka 6–7 minuter.", [360]],
    ["Koka 10-12 min", [600]],
    ["Stek 2 till 3 minuter per sida", [120]],
    ["Vila i 30 sekunder", [30]],
    ["Grädda 1 timme och 30 minuter", [5400]],
    ["Koka 1 tim 15 min", [4500]],
    ["Jäs i 1,5 timme", [5400]],
    ["Jäs i 1½ timme", [5400]],
    ["Baka ½ timme", [1800]],
    ["Låt stå en halvtimme", [1800]],
    ["Låt stå en halv timme", [1800]],
    ["Låt stå en och en halv timme", [5400]],
    ["Sjud en kvart", [900]],
    ["Sjud tre kvart", [2700]],
    ["Koka fem minuter", [300]],
    ["Koka fyrtiofem minuter", [2700]],
    ["Koka 5min", [300]],
    ["Koka 2 h", [7200]],
    ["Fräs 1 min. Häll sedan i och sjud 10 min.", [60, 600]],
    ["Koka i några minuter", []],
    ["Fräs någon minut", []],
    ["Koka ett par minuter", []],
    ["Sätt ugnen på 225 grader", []],
    ["Tillsätt 5 dl mjölk", []],
    ["Tillsätt 2 minimajs och 3 hg ost", []],
    ["Skär i 2 timjankvistar", []],
    ["Koka upp 0 minuter", []],
  ])("%s", (text, expected) => {
    expect(seconds(text)).toEqual(expected);
  });

  it("labels with the nearest verb in the same sentence", () => {
    expect(
      findDurations("Koka upp. Sänk värmen och sjud ca 10 min.")[0].verb
    ).toBe("Sjud");
    expect(findDurations("Koka upp vattnet. Vänta 3 min.")[0].verb).toBeNull();
  });
});

describe("formatClock", () => {
  it.each([
    [0, "0:00"],
    [65, "1:05"],
    [600, "10:00"],
    [3750, "1:02:30"],
    [-5, "0:00"],
  ])("%i", (value, expected) => expect(formatClock(value)).toBe(expected));
});

describe("highlightIngredients", () => {
  const marked = (text: string, names: string[]) =>
    highlightIngredients(text, names)
      .filter((s) => s.highlighted)
      .map((s) => s.text);

  it("matches inflected forms", () => {
    expect(marked("Smält smöret i en panna", ["Smör"])).toEqual(["smöret"]);
    expect(marked("Pressa klyftorna", ["klyfta"])).toEqual(["klyftorna"]);
  });
  it("does not match inside other words", () => {
    expect(marked("Lägg i äggen", ["ägg"])).toEqual(["äggen"]);
    expect(marked("Hacka rödlöken", ["lök"])).toEqual([]);
    expect(marked("Tillsätt smörgåsgurka", ["smör"])).toEqual([]);
  });
  it("prefers the longest name", () => {
    expect(
      marked("Krydda med rökt paprikapulver", ["paprika", "rökt paprikapulver"])
    ).toEqual(["rökt paprikapulver"]);
  });
  it("is lossless and safe with regex characters", () => {
    const text = "Rör i mjölk (3%) och salt.";
    const segments = highlightIngredients(text, ["mjölk (3%)", "salt"]);
    expect(segments.map((s) => s.text).join("")).toBe(text);
  });
});

describe("steps", () => {
  const groups = [
    { id: "b", name: "Sås", sort_order: 2 },
    { id: "a", name: "Pasta", sort_order: 1 },
  ];
  const instructions = [
    { id: "3", step: "Servera." },
    { id: "2", step: "Sjud 5 min.", group_id: "b" },
    {
      id: "1",
      step: "Koka pastan i 10 minuter.",
      group_id: "a",
      matched_ingredients: [
        { id: "i", name: "pasta", quantity: "400", measurement: "g" },
      ],
    },
  ];

  it("orders by group with ungrouped last", () => {
    expect(
      orderInstructions(instructions, groups).map((g) => g.name)
    ).toEqual(["Pasta", "Sås", null]);
  });
  it.each([null, undefined, []])("accepts %s groups", (none) => {
    const steps = buildCookSteps([{ step: "Koka." }, { step: "Servera." }], none);
    expect(steps.map((s) => s.number)).toEqual([1, 2]);
  });
  it("numbers steps, scales ingredients and suggests timers", () => {
    const steps = buildCookSteps(instructions, groups, 0.5);
    expect(steps.map((s) => [s.number, s.id])).toEqual([
      [1, "1"],
      [2, "2"],
      [3, "3"],
    ]);
    expect(steps[0].ingredients[0].label).toBe("200 g pasta");
    expect(steps[0].timers).toEqual([
      { id: "1:0", label: "Koka", seconds: 600 },
    ]);
    expect(steps[2].timers).toEqual([]);
  });
});

describe("timers", () => {
  const start = (now: number) =>
    timersReducer([], { type: "start", id: "t", label: "Koka", seconds: 10, now });

  it("counts down from an absolute end time", () => {
    const timers = start(1_000);
    expect(remainingMs(timers[0], 4_000)).toBe(7_000);
    expect(remainingMs(timers[0], 999_000)).toBe(0);
  });
  it("pauses and resumes without losing time", () => {
    const paused = timersReducer(start(0), { type: "toggle", id: "t", now: 4_000 });
    expect(remainingMs(paused[0], 60_000)).toBe(6_000);
    const resumed = timersReducer(paused, { type: "toggle", id: "t", now: 60_000 });
    expect(remainingMs(resumed[0], 61_000)).toBe(5_000);
  });
  it("alerts exactly once", () => {
    const timers = start(0);
    expect(dueTimers(timers, 9_999)).toHaveLength(0);
    expect(dueTimers(timers, 10_000)).toHaveLength(1);
    const alerted = timersReducer(timers, { type: "markAlerted", ids: ["t"] });
    expect(dueTimers(alerted, 10_001)).toHaveLength(0);
  });
  it("restarting replaces the existing timer", () => {
    const again = timersReducer(start(0), {
      type: "start", id: "t", label: "Koka", seconds: 10, now: 5_000,
    });
    expect(again).toHaveLength(1);
    expect(remainingMs(again[0], 5_000)).toBe(10_000);
  });
});
