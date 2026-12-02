import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

// Avoid loading the real module (which pulls bun:sqlite).
vi.mock("../../api/postgrest.js", () => ({}));

const { mealPlanTools } = await import("./meal-plans.js");
const tool = mealPlanTools.find((t) => t.name === "save_meal_plan");
const schema = z.object(tool?.inputSchema ?? {});

const accepts = (entry: Record<string, unknown>) =>
  schema.safeParse({
    week_start: "2026-11-16",
    preferences: {},
    entries: [{ suggested_name: "Tacos", ...entry }],
  }).success;

// Mirrors the CHECK constraints on meal_plan_entries (V24__meal_plans.sql).
describe("save_meal_plan entries", () => {
  it.each([1, 7])("accepts day %i", (day_of_week) => {
    expect(accepts({ day_of_week, meal_type: "middag" })).toBe(true);
  });
  it.each([0, 8])("rejects day %i", (day_of_week) => {
    expect(accepts({ day_of_week, meal_type: "middag" })).toBe(false);
  });
  it.each(["frukost", "lunch", "middag", "mellanmal"])("accepts %s", (meal_type) => {
    expect(accepts({ day_of_week: 1, meal_type })).toBe(true);
  });
  it("rejects meal types the database does not know", () => {
    expect(accepts({ day_of_week: 1, meal_type: "dinner" })).toBe(false);
  });
});
