import { PlanConflictError, type HouseholdPlan, type PlanStore } from "./domain.js";

function clone(plan: HouseholdPlan): HouseholdPlan {
  return structuredClone(plan);
}

export class InMemoryPlanStore implements PlanStore {
  private readonly plans = new Map<string, HouseholdPlan>();

  async create(plan: HouseholdPlan): Promise<void> {
    if (this.plans.has(plan.id)) throw new PlanConflictError(`Plan ${plan.id} already exists.`);
    this.plans.set(plan.id, clone(plan));
  }

  async replace(plan: HouseholdPlan, expectedRevision: number): Promise<void> {
    const current = this.plans.get(plan.id);
    if (!current || current.revision !== expectedRevision) {
      throw new PlanConflictError(`Plan ${plan.id} changed before the update could be saved.`);
    }
    this.plans.set(plan.id, clone(plan));
  }

  async get(planId: string): Promise<HouseholdPlan | undefined> {
    const plan = this.plans.get(planId);
    return plan ? clone(plan) : undefined;
  }

  async listForHousehold(householdId: string): Promise<HouseholdPlan[]> {
    return [...this.plans.values()]
      .filter((plan) => plan.householdId === householdId)
      .map(clone)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
