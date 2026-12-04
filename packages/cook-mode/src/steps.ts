import { scaleQuantity } from "@matrummet/types/quantity-utils";
import type { Instruction, InstructionGroup } from "@matrummet/types/types";
import { findDurations } from "./durations";
import { highlightIngredients, type TextSegment } from "./highlight";

export interface OrderedInstructionGroup {
  id: string | null;
  name: string | null;
  instructions: Instruction[];
}

export interface CookTimerSuggestion {
  id: string;
  label: string;
  seconds: number;
}

export interface CookStep {
  id: string;
  number: number;
  groupName: string | null;
  segments: TextSegment[];
  ingredients: { id: string; label: string }[];
  timers: CookTimerSuggestion[];
}

/**
 * Group instructions in display order; ungrouped instructions go last.
 * The database returns null groups for recipes without any.
 */
export function orderInstructions(
  instructions: Instruction[],
  groups?: InstructionGroup[] | null
): OrderedInstructionGroup[] {
  const details = new Map<string, { name: string; order: number }>();
  for (const group of groups ?? []) {
    if (group.id) {
      details.set(group.id, { name: group.name, order: group.sort_order ?? 0 });
    }
  }

  const byGroup = new Map<string | null, Instruction[]>();
  for (const instruction of instructions) {
    const id = instruction.group_id || null;
    const existing = byGroup.get(id);
    if (existing) existing.push(instruction);
    else byGroup.set(id, [instruction]);
  }

  return [...byGroup.entries()]
    .sort(([a], [b]) => {
      if (a === null) return 1;
      if (b === null) return -1;
      return (details.get(a)?.order ?? 0) - (details.get(b)?.order ?? 0);
    })
    .map(([id, items]) => ({
      id,
      name: (id && details.get(id)?.name) || null,
      instructions: items,
    }));
}

export function buildCookSteps(
  instructions: Instruction[],
  groups?: InstructionGroup[] | null,
  scaleFactor = 1
): CookStep[] {
  const steps: CookStep[] = [];

  for (const group of orderInstructions(instructions, groups)) {
    for (const instruction of group.instructions) {
      const number = steps.length + 1;
      const id = instruction.id ?? `step-${number}`;
      const matched = instruction.matched_ingredients ?? [];

      steps.push({
        id,
        number,
        groupName: group.name,
        segments: highlightIngredients(
          instruction.step,
          matched.map((ingredient) => ingredient.name)
        ),
        ingredients: matched.map((ingredient) => ({
          id: ingredient.id,
          label: [
            ingredient.quantity
              ? scaleQuantity(ingredient.quantity, scaleFactor)
              : null,
            ingredient.measurement,
            ingredient.name,
          ]
            .filter(Boolean)
            .join(" "),
        })),
        timers: findDurations(instruction.step).map((duration, index) => ({
          id: `${id}:${index}`,
          label: duration.verb ?? `Steg ${number}`,
          seconds: duration.seconds,
        })),
      });
    }
  }

  return steps;
}
