import { PlanQualityError, type ProposePlanInput } from "./domain.js";

const vaguePatterns = [
  /complete the main work/i,
  /handle any remaining items/i,
  /gather what is needed/i,
  /prepare what is needed/i,
  /confirm scope/i,
];

export function validateTaskTitles(input: ProposePlanInput, titles: string[]): string[] {
  const normalized = titles.map((title) => title.trim()).filter(Boolean);
  if (normalized.length < 4 || normalized.length > 12) {
    throw new PlanQualityError("A useful plan must contain between 4 and 12 concrete tasks.");
  }
  if (new Set(normalized.map((title) => title.toLocaleLowerCase())).size !== normalized.length) {
    throw new PlanQualityError("The generated plan contains duplicate tasks.");
  }
  for (const title of normalized) {
    if (title.length < 18 || title.length > 140 || vaguePatterns.some((pattern) => pattern.test(title))) {
      throw new PlanQualityError(`The generated task is too vague: ${title}`);
    }
  }
  if (input.members.length === 0) throw new PlanQualityError("At least one responsible person is required.");
  return normalized;
}
