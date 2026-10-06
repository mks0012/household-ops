import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlanningService } from "../src/planning-service.js";
import { InMemoryPlanStore } from "../src/store.js";

const scenarios: Array<[string, RegExp]> = [
  ["Prepare for my grandparents to visit", /sleeping arrangements|guest area/i],
  ["Get ready for my grand parents arriving", /sleeping arrangements|guest area/i],
  ["Prepare for house guests staying over", /sleeping arrangements|guest area/i],
  ["Get the spare room ready for visitors", /sleeping arrangements|guest area/i],
  ["Organise a birthday for twelve people", /guest count|invitations/i],
  ["Host an event for our anniversary", /guest count|invitations/i],
  ["Plan dinner for visiting family", /guest count|menu/i],
  ["Prepare for our flight to Singapore", /bookings|identification/i],
  ["Get everyone ready for a holiday", /bookings|packing/i],
  ["Plan the family journey abroad", /bookings|documents/i],
  ["Prepare our vehicle for the mechanic", /mileage|service-history/i],
  ["Take the car to the service center", /mileage|service appointment/i],
  ["Take the automobile to the service centre", /mileage|service appointment/i],
  ["Prepare for relocation to a new house", /moving schedule|utilities/i],
  ["Organize the storage room", /Inventory|storage zones/i],
  ["Organise and declutter the cupboard", /Inventory|donate/i],
  ["Repair the leaking kitchen tap", /materials|tools|affected area/i],
  ["Renovate and paint the bedroom", /materials|protect nearby/i],
  ["Buy groceries for the week", /essentials|maximum total budget/i],
  ["Prepare the house for a new puppy", /feeding quantities|veterinary care/i],
  ["Buy a new car", /insurance|test-drive|on-road price/i],
  ["Organize a garage sale", /price every item|advertise the sale/i],
];

describe("planner scenario simulations", () => {
  for (const [goal, expected] of scenarios) {
    it(`handles: ${goal}`, async () => {
      const service = new PlanningService(new InMemoryPlanStore(), () => new Date("2026-10-01T10:00:00.000Z"));
      const plan = await service.proposePlan({
        householdId: "simulation-home",
        goal,
        dueDate: "2026-10-20",
        members: ["Jim", "Priya", "Jim", "  "],
        constraints: [],
      });

      assert.equal(plan.status, "draft");
      assert.ok(plan.tasks.length >= 4 && plan.tasks.length <= 12);
      assert.match(plan.tasks.map((task) => task.title).join(" "), expected);
      assert.equal(new Set(plan.tasks.map((task) => task.title.toLocaleLowerCase())).size, plan.tasks.length);
      assert.ok(plan.tasks.every((task) => ["Jim", "Priya"].includes(task.owner)));
      assert.ok(plan.tasks.every((task) => task.dueDate >= "2026-10-01" && task.dueDate <= plan.dueDate));
    });
  }

  it("turns different constraint types into visible tasks without exceeding limits", async () => {
    const service = new PlanningService(new InMemoryPlanStore(), () => new Date("2026-10-01T10:00:00.000Z"));
    const plan = await service.proposePlan({
      householdId: "simulation-home",
      goal: "Prepare for house guests",
      dueDate: "2026-10-20",
      members: ["Jim", "Priya"],
      constraints: ["Keep spending under ₹5,000", "Finish noisy work before 7 PM", "Wheelchair access is required"],
    });

    const titles = plan.tasks.map((task) => task.title).join(" ");
    assert.match(titles, /agreed budget/i);
    assert.match(titles, /stated time limits/i);
    assert.match(titles, /accessibility/i);
    assert.ok(plan.tasks.length <= 12);
    assert.deepEqual(plan.constraints, ["Keep spending under ₹5,000", "Finish noisy work before 7 PM", "Wheelchair access is required"]);
  });

  it("does not assign work before a member becomes available", async () => {
    const service = new PlanningService(new InMemoryPlanStore(), () => new Date("2026-10-01T10:00:00.000Z"));
    const plan = await service.proposePlan({
      householdId: "simulation-home",
      goal: "Prepare for house guests",
      dueDate: "2026-10-20",
      members: ["Arun", "Priya"],
      constraints: ["Arun is unavailable until 2026-10-19"],
    });

    assert.ok(plan.tasks.filter((task) => task.dueDate < "2026-10-19").every((task) => task.owner === "Priya"));
    assert.ok(plan.tasks.some((task) => task.owner === "Arun" && task.dueDate >= "2026-10-19"));
  });
});
