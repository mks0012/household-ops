import { randomUUID } from "node:crypto";
import {
  ApprovalRequiredError,
  InvalidPlanInputError,
  PlanConflictError,
  PlanNotFoundError,
  PlanQualityError,
  type HouseholdPlan,
  type HouseholdRequestInput,
  type HouseholdTask,
  type PlanStore,
  type ProposePlanInput,
  type RequestAssessment,
} from "./domain.js";
import { validateTaskTitles } from "./plan-quality.js";

export type TaskGenerator = (input: ProposePlanInput) => Promise<string[]>;

function conciseGoal(goal: string): string {
  const normalized = goal.trim().replace(/\s+/g, " ");
  return normalized.length <= 54 ? normalized : `${normalized.slice(0, 51)}...`;
}

function constraintTaskTitles(constraints: string[]): string[] {
  const tasks: string[] = [];
  const other: string[] = [];
  for (const constraint of constraints) {
    const normalized = constraint.toLocaleLowerCase();
    let matched = false;
    if (/budget|cost|spend|₹|\$|inr|usd/.test(normalized)) {
      tasks.push("Create a shopping list and keep purchases within the agreed budget");
      matched = true;
    }
    if (/before|after|time|quiet|noisy|\b(?:am|pm)\b/.test(normalized)) {
      tasks.push("Schedule time-sensitive work within the stated time limits");
      matched = true;
    }
    if (/access|mobility|wheelchair|allerg|diet|medical/.test(normalized)) {
      tasks.push("Confirm accessibility, dietary, and comfort requirements");
      matched = true;
    }
    if (/unavailable|not available|cannot|can't|must not|should not|unable to/.test(normalized)) {
      tasks.push("Confirm member availability and capability restrictions before assigning work");
      matched = true;
    }
    if (!matched) other.push(constraint);
  }
  if (other.length) tasks.push("Review and satisfy every additional recorded requirement before starting");
  return [...new Set(tasks)];
}

function taskTitlesForGoal(input: ProposePlanInput): string[] {
  const normalized = input.goal.toLocaleLowerCase();
  let tasks: string[];
  const vehicle = /\bcar\b|vehicle|automobile/.test(normalized);
  const purchasingVehicle = vehicle && /\b(?:buy|purchase|choose|shop for|replace)\b/.test(normalized);
  const servicingVehicle = /service cent(?:er|re)|mechanic/.test(normalized)
    || (vehicle && /\b(?:service|repair|maintain|maintenance|garage)\b/.test(normalized));
  if (/garage sale|yard sale/.test(normalized)) {
    tasks = [
      "Select sale items and separate anything the household wants to keep",
      "Clean, test, group, and price every item for sale",
      "Choose the sale date and check any local permit or signage rules",
      "Advertise the sale with accurate photos, categories, location, and hours",
      "Arrange tables, labels, payment options, change, and weather protection",
      "Set up the sale area safely and keep valuable items supervised",
      "Remove signs and donate, store, or dispose of unsold items",
    ];
  } else if (purchasingVehicle) {
    tasks = [
      "Set the total purchase budget including insurance, registration, tax, and initial maintenance",
      "List required vehicle features and separate them from optional preferences",
      "Compare suitable models using reliability, safety, running cost, and resale information",
      "Shortlist vehicles and verify ownership, service history, recalls, and accident records",
      "Inspect and test-drive the shortlisted vehicles or arrange an independent inspection",
      "Compare financing, warranty, insurance, and final on-road price in writing",
      "Verify all documents and payment details before accepting delivery",
    ];
  } else if (servicingVehicle) {
    tasks = [
      "Confirm the service appointment, location, and drop-off time",
      "Record the mileage, warning lights, symptoms, and requested work",
      "Gather the registration, warranty, insurance, and service-history documents",
      "Remove valuables and personal items from the cabin and boot",
      "Photograph the vehicle and note any existing exterior or interior damage",
      "Prepare the spare key and any security or locking-wheel-nut key",
      "Arrange transport after drop-off and confirm the pickup contact details",
    ];
  } else if (
    /grand\s*parent|house\s*guest|guest|visitor|visiting|staying over/.test(normalized) &&
    !/party|celebration|dinner|meal/.test(normalized)
  ) {
    tasks = [
      "Confirm arrival details, sleeping arrangements, and guest needs",
      "Prepare the guest area, fresh linens, and essential supplies",
      "Stock the bathroom and organize towels and toiletries",
      "Plan meals and purchase the required groceries",
      "Clean the kitchen, bathroom, and shared living spaces",
      "Complete a final comfort and safety check",
    ];
  } else if (/party|celebration|birthday|anniversary|dinner|meal|host an event/.test(normalized)) {
    tasks = [
      "Confirm the guest count, menu, and budget",
      "Send invitations and collect dietary requirements",
      "Purchase food, drinks, and required household supplies",
      "Prepare food and drinks according to the schedule",
      "Set up seating, serving areas, and decorations",
      "Complete the final hosting and cleanup check",
    ];
  } else if (/trip|travel|holiday|vacation|flight|journey/.test(normalized)) {
    tasks = [
      "Confirm bookings, timings, and travel requirements",
      "Prepare identification, tickets, and essential documents",
      "Create packing lists and prepare luggage",
      "Arrange pet care, deliveries, and home security",
      "Download maps, confirmations, and emergency contacts",
      "Complete the departure checklist and final checks",
    ];
  } else if (/move|moving|relocat/.test(normalized)) {
    tasks = [
      "Confirm the moving schedule and divide responsibilities",
      "Sort belongings into keep, donate, and discard groups",
      "Pack and label non-essential rooms",
      "Prepare documents, valuables, and an essentials box",
      "Confirm transport, utilities, and address changes",
      "Clean the property after packing",
      "Complete the final property and handover checks",
    ];
  } else if (/organize|organise|declutter|storage room|closet|cupboard/.test(normalized)) {
    tasks = [
      "Inventory the space and identify items that no longer belong there",
      "Sort items into keep, relocate, donate, recycle, and discard groups",
      "Group retained items by how often and where they are used",
      "Assign labeled storage zones and place frequently used items within reach",
      "Remove donation and discard items and complete a final inventory check",
    ];
  } else if (/paint|plumb|electric|install|maintenance|clean|repair|renovat/.test(normalized)) {
    tasks = [
      "Inspect the affected area and document the required result",
      "List the materials, tools, safety equipment, and professional help needed",
      "Set the work sequence and protect nearby furniture and surfaces",
      "Complete the highest-priority work and record progress",
      "Test the result safely and note anything still unresolved",
    ];
  } else if (/buy|purchase|shop|shopping|grocer/.test(normalized)) {
    tasks = [
      "List required items and separate essentials from optional purchases",
      "Set a maximum total budget and limits for expensive items",
      "Compare availability, total price, warranty, and return terms",
      "Make the purchases and save receipts or order confirmations",
      "Check delivered items and resolve anything missing or damaged",
    ];
  } else if (/puppy|dog|kitten|cat|pet/.test(normalized)) {
    tasks = [
      "Confirm feeding quantities, meal times, allergies, and foods the pet must avoid",
      "Assign daily feeding, fresh-water, exercise, toilet, and cleanup responsibilities",
      "Prepare a safe sleeping area and remove household hazards within the pet's reach",
      "Store food, medicines, cleaning supplies, and emergency contacts in labeled locations",
      "Schedule veterinary care, vaccinations, identification, and preventive treatments",
      "Record the routine and review appetite, behavior, and health changes each day",
    ];
  } else {
    tasks = [
      `Define the exact result and completion criteria for ${conciseGoal(input.goal)}`,
      "Collect the essential information, supplies, and decisions before starting",
      "Assign the first practical actions and record their progress",
      "Resolve identified blockers and complete the remaining agreed work",
      "Review the result against the completion criteria and record follow-up actions",
    ];
  }
  return [...constraintTaskTitles(input.constraints), ...tasks];
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isoDay(value: string): string | undefined {
  const trimmed = value.trim();
  if (DATE_ONLY.test(trimmed)) {
    const date = new Date(`${trimmed}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === trimmed ? trimmed : undefined;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

function vagueGoal(goal: string): boolean {
  return /^(?:do|handle|organize|organise|plan|prepare|fix|help)(?:\s+(?:everything|anything|things?|stuff|it|this))?$/i.test(goal.trim());
}

function memberCanOwn(member: string, title: string, dueDate: string, constraints: string[]): boolean {
  const memberName = member.toLocaleLowerCase();
  const task = title.toLocaleLowerCase();
  for (const constraint of constraints) {
    const normalized = constraint.toLocaleLowerCase();
    if (!normalized.includes(memberName)) continue;
    const unavailable = normalized.match(/(?:unavailable|not available)\s+until\s+(\d{4}-\d{2}-\d{2})/);
    if (unavailable?.[1] && isoDay(unavailable[1]) && dueDate < unavailable[1]) return false;
    const restriction = normalized.match(/(?:cannot|can't|must not|should not|unable to)\s+(.+)$/)?.[1];
    if (!restriction) continue;
    const words = restriction.split(/[^a-z0-9]+/).filter((word) => word.length > 3);
    const aliases: Record<string, string[]> = { cook: ["cook", "food", "meal"], lift: ["lift", "carry", "move"] };
    if (words.some((word) => (aliases[word] ?? [word]).some((candidate) => task.includes(candidate)))) return false;
  }
  return true;
}

function dayNumber(value: string): number {
  return Date.parse(`${value}T00:00:00.000Z`);
}

function stagedDueDates(today: string, dueDate: string, count: number): string[] {
  const start = dayNumber(today);
  const spanDays = Math.max(0, Math.round((dayNumber(dueDate) - start) / 86_400_000));
  return Array.from({ length: count }, (_, index) => {
    const offset = Math.min(spanDays, Math.round(spanDays * ((index + 1) / count)));
    return new Date(start + offset * 86_400_000).toISOString().slice(0, 10);
  });
}

export class PlanningService {
  constructor(
    private readonly store: PlanStore,
    private readonly now: () => Date = () => new Date(),
    private readonly generateTasks: TaskGenerator = async (input) => taskTitlesForGoal(input),
  ) {}

  assessRequest(input: HouseholdRequestInput): RequestAssessment {
    const goal = input.goal?.trim().replace(/\s+/g, " ");
    const members = [...new Set((input.members ?? []).map((member) => member.trim()).filter(Boolean))];
    const constraints = (input.constraints ?? []).map((constraint) => constraint.trim()).filter(Boolean);
    const parsedDueDate = input.dueDate ? isoDay(input.dueDate) : undefined;
    const today = this.now().toISOString().slice(0, 10);
    const dueDate = parsedDueDate && dayNumber(parsedDueDate) >= dayNumber(today) ? parsedDueDate : undefined;
    const missing: RequestAssessment["missing"] = [];
    const questions: string[] = [];

    if (!goal || goal.length < 5 || vagueGoal(goal)) {
      missing.push("goal");
      questions.push("What outcome should the household complete?");
    }
    if (!input.dueDate?.trim()) {
      missing.push("dueDate");
      questions.push("When does this need to be finished?");
    } else if (!parsedDueDate) {
      missing.push("dueDate");
      questions.push("What specific calendar date should I use for the deadline?");
    } else if (!dueDate) {
      missing.push("dueDate");
      questions.push(`The deadline ${parsedDueDate} has passed. What future date should I use?`);
    }
    if (members.length === 0) {
      missing.push("members");
      questions.push("Who can own tasks in this plan?");
    }

    return {
      ready: missing.length === 0,
      missing,
      questions,
      normalized: { goal: goal || undefined, dueDate, members, constraints },
    };
  }

  async proposePlan(input: ProposePlanInput): Promise<HouseholdPlan> {
    const plan = await this.buildDraft(input);
    await this.store.create(plan);
    return plan;
  }

  async revisePlan(
    planId: string,
    expectedRevision: number,
    input: ProposePlanInput,
  ): Promise<HouseholdPlan> {
    const current = await this.requirePlan(planId);
    if (current.revision !== expectedRevision) {
      throw new PlanConflictError(
        `Plan revision changed from ${expectedRevision} to ${current.revision}. Review it before revising.`,
      );
    }
    if (current.status !== "draft") throw new PlanConflictError("Only a draft plan can be revised.");
    if (input.householdId.trim() !== current.householdId) {
      throw new PlanConflictError("A plan cannot be moved to a different household during revision.");
    }

    const replacement = await this.buildDraft(input);
    const revised: HouseholdPlan = {
      ...replacement,
      id: current.id,
      createdAt: current.createdAt,
      revision: current.revision + 1,
    };
    await this.store.replace(revised, current.revision);
    return revised;
  }

  private async buildDraft(input: ProposePlanInput): Promise<HouseholdPlan> {
    const members = [...new Set(input.members.map((member) => member.trim()).filter(Boolean))];
    if (members.length === 0) {
      throw new InvalidPlanInputError("At least one household member is required.");
    }
    if (vagueGoal(input.goal)) throw new InvalidPlanInputError("Describe the specific household outcome before creating a plan.");

    const dueDate = isoDay(input.dueDate);
    const today = this.now().toISOString().slice(0, 10);
    if (!dueDate) throw new InvalidPlanInputError("The due date must be a valid ISO 8601 date or date-time.");
    if (dayNumber(dueDate) < dayNumber(today)) {
      throw new InvalidPlanInputError(`The due date ${dueDate} is before today (${today}).`);
    }

    let generated: string[];
    try {
      generated = await this.generateTasks({ ...input, members, dueDate });
    } catch {
      generated = taskTitlesForGoal({ ...input, members, dueDate });
    }
    const taskTitles = validateTaskTitles(input, generated);
    const taskDueDates = stagedDueDates(today, dueDate, taskTitles.length);

    let memberCursor = 0;
    const constraints = input.constraints.map((constraint) => constraint.trim()).filter(Boolean);
    const tasks: HouseholdTask[] = taskTitles.map((title, index) => {
      const due = taskDueDates[index]!;
      const ordered = [...members.slice(memberCursor), ...members.slice(0, memberCursor)];
      const owner = ordered.find((member) => memberCanOwn(member, title, due, constraints));
      if (!owner) {
        throw new InvalidPlanInputError(`No listed household member can own “${title}” by ${due}. Revise the deadline, people, or constraints.`);
      }
      memberCursor = (members.indexOf(owner) + 1) % members.length;
      return { id: randomUUID(), title, owner, dueDate: due, status: "pending" };
    });

    const plan: HouseholdPlan = {
      id: randomUUID(),
      householdId: input.householdId,
      goal: input.goal.trim(),
      dueDate,
      constraints,
      status: "draft",
      revision: 1,
      createdAt: this.now().toISOString(),
      tasks,
    };

    return plan;
  }

  async approvePlan(planId: string, approver: string, expectedRevision: number): Promise<HouseholdPlan> {
    const plan = await this.requirePlan(planId);
    if (plan.revision !== expectedRevision) {
      throw new PlanConflictError(
        `Plan revision changed from ${expectedRevision} to ${plan.revision}. Review it before approving.`,
      );
    }
    if (plan.status !== "draft") {
      throw new PlanConflictError(`Plan is already ${plan.status}.`);
    }

    const approved: HouseholdPlan = {
      ...plan,
      status: "approved",
      approvedBy: approver.trim(),
      revision: plan.revision + 1,
    };
    await this.store.replace(approved, plan.revision);
    return approved;
  }

  async completeTask(planId: string, taskId: string): Promise<HouseholdPlan> {
    const plan = await this.requirePlan(planId);
    if (plan.status === "draft") {
      throw new ApprovalRequiredError("Approve the plan before completing tasks.");
    }

    const currentTask = plan.tasks.find((task) => task.id === taskId);
    if (!currentTask) throw new PlanNotFoundError(`Task ${taskId} was not found in plan ${planId}.`);
    if (currentTask.status === "completed") return plan;

    const tasks = plan.tasks.map((task) => {
      if (task.id !== taskId) return task;
      return { ...task, status: "completed" as const };
    });

    const updated: HouseholdPlan = {
      ...plan,
      tasks,
      status: tasks.every((task) => task.status === "completed") ? "completed" : plan.status,
      revision: plan.revision + 1,
    };
    await this.store.replace(updated, plan.revision);
    return updated;
  }

  async getBriefing(householdId: string, member?: string): Promise<HouseholdPlan[]> {
    const plans = await this.store.listForHousehold(householdId);
    if (!member) return plans;
    const normalized = member.trim().toLocaleLowerCase();
    return plans
      .map((plan) => ({
        ...plan,
        tasks: plan.tasks.filter((task) => task.owner.toLocaleLowerCase() === normalized),
      }))
      .filter((plan) => plan.tasks.length > 0);
  }

  private async requirePlan(planId: string): Promise<HouseholdPlan> {
    const plan = await this.store.get(planId);
    if (!plan) throw new PlanNotFoundError(`Plan ${planId} was not found.`);
    return plan;
  }
}
