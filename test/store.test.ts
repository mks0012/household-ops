import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlanConflictError, type HouseholdPlan } from "../src/domain.js";
import { InMemoryPlanStore } from "../src/store.js";

const plan: HouseholdPlan = {
  id: "plan-1",
  householdId: "home-1",
  goal: "Prepare for guests",
  dueDate: "2026-10-10",
  constraints: [],
  status: "draft",
  revision: 1,
  createdAt: "2026-09-29T12:00:00.000Z",
  tasks: [],
};

describe("InMemoryPlanStore", () => {
  it("prevents duplicate creation and stale replacement", async () => {
    const store = new InMemoryPlanStore();
    await store.create(plan);
    await assert.rejects(store.create(plan), PlanConflictError);
    await assert.rejects(store.replace({ ...plan, revision: 2 }, 2), PlanConflictError);
    await store.replace({ ...plan, revision: 2 }, 1);
    assert.equal((await store.get(plan.id))?.revision, 2);
  });
});
