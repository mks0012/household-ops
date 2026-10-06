export type PlanStatus = "draft" | "approved" | "completed";
export type TaskStatus = "pending" | "completed";

export interface HouseholdTask {
  id: string;
  title: string;
  owner: string;
  dueDate: string;
  status: TaskStatus;
}

export interface HouseholdPlan {
  id: string;
  householdId: string;
  goal: string;
  dueDate: string;
  constraints: string[];
  status: PlanStatus;
  revision: number;
  createdAt: string;
  approvedBy?: string;
  tasks: HouseholdTask[];
}

export interface ProposePlanInput {
  householdId: string;
  goal: string;
  dueDate: string;
  members: string[];
  constraints: string[];
}

export interface HouseholdRequestInput {
  goal?: string | undefined;
  dueDate?: string | undefined;
  members?: string[] | undefined;
  constraints?: string[] | undefined;
}

export interface RequestAssessment {
  ready: boolean;
  missing: Array<"goal" | "dueDate" | "members">;
  questions: string[];
  normalized: {
    goal?: string | undefined;
    dueDate?: string | undefined;
    members: string[];
    constraints: string[];
  };
}

export interface PlanStore {
  create(plan: HouseholdPlan): Promise<void>;
  replace(plan: HouseholdPlan, expectedRevision: number): Promise<void>;
  get(planId: string): Promise<HouseholdPlan | undefined>;
  listForHousehold(householdId: string): Promise<HouseholdPlan[]>;
}

export class PlanNotFoundError extends Error {}
export class PlanConflictError extends Error {}
export class ApprovalRequiredError extends Error {}
export class PlanQualityError extends Error {}
export class InvalidPlanInputError extends Error {}
