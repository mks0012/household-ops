import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApprovalRequiredError, InvalidPlanInputError, PlanConflictError } from "../src/domain.js";
import { PlanningService } from "../src/planning-service.js";
import { InMemoryPlanStore } from "../src/store.js";

function createService() {
  return new PlanningService(new InMemoryPlanStore(), () => new Date("2026-09-29T12:00:00.000Z"));
}

describe("PlanningService", () => {
  it("asks only for details required before planning", () => {
    const service = createService();
    const incomplete = service.assessRequest({ goal: "Prepare for grandparents" });
    assert.equal(incomplete.ready, false);
    assert.deepEqual(incomplete.missing, ["dueDate", "members"]);
    assert.match(incomplete.questions.join(" "), /finished/i);
    assert.match(incomplete.questions.join(" "), /own tasks/i);

    const ready = service.assessRequest({
      goal: "Prepare for grandparents",
      dueDate: "2026-10-10",
      members: [" Maya ", "Maya", "Arun"],
      constraints: [" Finish noisy work before 7 PM "],
    });
    assert.equal(ready.ready, true);
    assert.deepEqual(ready.missing, []);
    assert.deepEqual(ready.normalized.members, ["Maya", "Arun"]);
    assert.deepEqual(ready.normalized.constraints, ["Finish noisy work before 7 PM"]);
  });

  it("asks for a replacement when the supplied deadline is invalid or past", () => {
    const service = createService();
    const invalid = service.assessRequest({ goal: "Prepare for guests", dueDate: "sometime soon", members: ["Maya"] });
    assert.deepEqual(invalid.missing, ["dueDate"]);
    assert.match(invalid.questions[0] ?? "", /specific calendar date/i);

    const past = service.assessRequest({ goal: "Prepare for guests", dueDate: "2026-09-28", members: ["Maya"] });
    assert.deepEqual(past.missing, ["dueDate"]);
    assert.match(past.questions[0] ?? "", /has passed/i);

    const impossible = service.assessRequest({ goal: "Prepare for guests", dueDate: "2027-02-30", members: ["Maya"] });
    assert.deepEqual(impossible.missing, ["dueDate"]);

    const vague = service.assessRequest({ goal: "Do everything", dueDate: "2026-10-10", members: ["Maya"] });
    assert.deepEqual(vague.missing, ["goal"]);
  });

  it("creates a draft with work distributed across household members", async () => {
    const service = createService();
    const plan = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare the apartment for visiting grandparents",
      dueDate: "2026-10-10",
      members: ["Maya", "Arun"],
      constraints: ["Keep spending under 5000 INR"],
    });

    assert.equal(plan.status, "draft");
    assert.equal(plan.revision, 1);
    assert.equal(plan.tasks.length, 7);
    assert.deepEqual(new Set(plan.tasks.map((task) => task.owner)), new Set(["Maya", "Arun"]));
    assert.ok(plan.tasks.some((task) => task.title.includes("budget")));
  });

  it("varies task count and content by goal and constraints", async () => {
    const service = createService();
    const travel = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare for our family vacation",
      dueDate: "2026-10-10",
      members: ["Maya", "Arun", "Leela"],
      constraints: ["Finish packing before 8 PM"],
    });
    assert.equal(travel.tasks.length, 7);
    assert.ok(travel.tasks.some((task) => task.title.includes("documents")));
    assert.ok(travel.tasks.some((task) => task.title.includes("time limits")));

    const general = await service.proposePlan({
      householdId: "home-1",
      goal: "Organize the storage room",
      dueDate: "2026-10-10",
      members: ["Maya"],
      constraints: [],
    });
    assert.equal(general.tasks.length, 5);
    assert.ok(general.tasks.some((task) => task.title.includes("Inventory")));
  });

  it("creates a specific vehicle service checklist", async () => {
    const service = createService();
    const plan = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare the car for delivery to the service centre",
      dueDate: "2026-10-10",
      members: ["Manoj"],
      constraints: [],
    });

    assert.equal(plan.tasks.length, 7);
    assert.ok(plan.tasks.some((task) => task.title.includes("mileage")));
    assert.ok(plan.tasks.some((task) => task.title.includes("service-history")));
    assert.ok(plan.tasks.some((task) => task.title.includes("valuables")));
    assert.ok(new Set(plan.tasks.map((task) => task.dueDate)).size > 1);
    assert.ok(plan.tasks.every((task) => task.dueDate <= plan.dueDate));
  });

  it("uses the local fallback when an external planner is unavailable", async () => {
    const service = new PlanningService(
      new InMemoryPlanStore(),
      () => new Date("2026-09-29T12:00:00.000Z"),
      async () => { throw new Error("Bedrock unavailable"); },
    );
    const plan = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare the car for delivery to the service centre",
      dueDate: "2026-10-10",
      members: ["Manoj"],
      constraints: [],
    });
    assert.ok(plan.tasks.some((task) => task.title.includes("mileage")));
    assert.equal(plan.status, "draft");
  });

  it("revises only the reviewed draft revision without creating a duplicate plan", async () => {
    const service = createService();
    const original = await service.proposePlan({
      householdId: "home-1", goal: "Prepare for guests", dueDate: "2026-10-10", members: ["Maya"], constraints: [],
    });
    const revised = await service.revisePlan(original.id, original.revision, {
      householdId: "home-1", goal: "Prepare our car for service", dueDate: "2026-10-11", members: ["Maya", "Arun"], constraints: [],
    });
    assert.equal(revised.id, original.id);
    assert.equal(revised.revision, 2);
    assert.ok(revised.tasks.some((task) => task.title.includes("mileage")));
    assert.equal((await service.getBriefing("home-1")).length, 1);
    await assert.rejects(service.approvePlan(original.id, "Maya", 1), PlanConflictError);
  });

  it("rejects malformed and past deadlines", async () => {
    const service = createService();
    const base = { householdId: "home-1", goal: "Prepare for guests", members: ["Maya"], constraints: [] };
    await assert.rejects(service.proposePlan({ ...base, dueDate: "tomorrow-ish" }), InvalidPlanInputError);
    await assert.rejects(service.proposePlan({ ...base, dueDate: "2026-09-28" }), InvalidPlanInputError);
  });

  it("requires explicit approval before a task can be completed", async () => {
    const service = createService();
    const plan = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare for guests",
      dueDate: "2026-10-10",
      members: ["Maya"],
      constraints: [],
    });

    await assert.rejects(service.completeTask(plan.id, plan.tasks[0]!.id), ApprovalRequiredError);
  });

  it("rejects stale approval and preserves the reviewed revision", async () => {
    const service = createService();
    const plan = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare for guests",
      dueDate: "2026-10-10",
      members: ["Maya"],
      constraints: [],
    });

    await assert.rejects(service.approvePlan(plan.id, "Maya", 2), PlanConflictError);
    const approved = await service.approvePlan(plan.id, "Maya", 1);
    assert.equal(approved.status, "approved");
    assert.equal(approved.revision, 2);
  });

  it("marks a plan completed when every approved task is done", async () => {
    const service = createService();
    const draft = await service.proposePlan({
      householdId: "home-1",
      goal: "Prepare for guests",
      dueDate: "2026-10-10",
      members: ["Maya"],
      constraints: [],
    });
    let plan = await service.approvePlan(draft.id, "Maya", draft.revision);

    for (const task of plan.tasks) {
      plan = await service.completeTask(plan.id, task.id);
    }

    assert.equal(plan.status, "completed");
    assert.equal(plan.tasks.every((task) => task.status === "completed"), true);
  });

  it("does not create a new revision when an already completed task is repeated", async () => {
    const service = createService();
    const draft = await service.proposePlan({
      householdId: "home-1", goal: "Prepare for guests", dueDate: "2026-10-10", members: ["Maya"], constraints: [],
    });
    const approved = await service.approvePlan(draft.id, "Maya", draft.revision);
    const completed = await service.completeTask(approved.id, approved.tasks[0]!.id);
    const repeated = await service.completeTask(completed.id, completed.tasks[0]!.id);
    assert.equal(repeated.revision, completed.revision);
  });
});
