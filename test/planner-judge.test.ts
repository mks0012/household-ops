import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlanQualityError, type ProposePlanInput } from "../src/domain.js";
import { PlanningService } from "../src/planning-service.js";
import { InMemoryPlanStore } from "../src/store.js";

const scenarios: Array<{ goal: string; minimum: number; expected: RegExp }> = [
  { goal: "Prepare our home for visiting grandparents", minimum: 6, expected: /sleeping|guest area/ },
  { goal: "Prepare for arrival of my grand parents", minimum: 6, expected: /sleeping|guest area/ },
  { goal: "Plan a birthday dinner for twelve guests", minimum: 6, expected: /guest count|menu/ },
  { goal: "Get the family ready for an overseas vacation", minimum: 6, expected: /documents|bookings/ },
  { goal: "Prepare the apartment for moving day", minimum: 7, expected: /pack|utilities/ },
  { goal: "Prepare the car for delivery to the service centre", minimum: 7, expected: /mileage|service-history/ },
];

function input(goal: string): ProposePlanInput {
  return {
    householdId: "judge-home",
    goal,
    dueDate: "2026-10-10",
    members: ["Maya", "Arun"],
    constraints: [],
  };
}

describe("planner judge", () => {
  for (const scenario of scenarios) {
    it(`produces a specific plan for: ${scenario.goal}`, async () => {
      const service = new PlanningService(
        new InMemoryPlanStore(),
        () => new Date("2026-10-01T10:00:00.000Z"),
      );
      const plan = await service.proposePlan(input(scenario.goal));
      assert.ok(plan.tasks.length >= scenario.minimum);
      assert.match(plan.tasks.map((task) => task.title).join(" "), scenario.expected);
      assert.deepEqual(new Set(plan.tasks.map((task) => task.owner)), new Set(["Maya", "Arun"]));
    });
  }

  it("rejects vague LLM output instead of showing it to a user", async () => {
    const service = new PlanningService(
      new InMemoryPlanStore(),
      () => new Date("2026-09-29T12:00:00.000Z"),
      async () => [
        "Confirm scope for the request",
        "Gather what is needed",
        "Complete the main work",
        "Handle any remaining items",
      ],
    );
    await assert.rejects(service.proposePlan(input("A new household goal")), PlanQualityError);
  });

  it("rejects duplicate generated tasks", async () => {
    const duplicate = "Create a detailed checklist with measurable completion criteria";
    const service = new PlanningService(
      new InMemoryPlanStore(),
      () => new Date("2026-09-29T12:00:00.000Z"),
      async () => [duplicate, duplicate, "Assign each checklist item to a responsible household member", "Verify every checklist item before the deadline"],
    );
    await assert.rejects(service.proposePlan(input("A new household goal")), PlanQualityError);
  });
});
