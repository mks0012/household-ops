import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import {
  ApprovalRequiredError,
  InvalidPlanInputError,
  PlanConflictError,
  PlanNotFoundError,
  PlanQualityError,
  type HouseholdPlan,
} from "./domain.js";
import type { PlanningService } from "./planning-service.js";

const TaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  owner: z.string(),
  dueDate: z.string(),
  status: z.enum(["pending", "completed"]),
});

const PlanSchema = z.object({
  id: z.string(),
  householdId: z.string(),
  goal: z.string(),
  dueDate: z.string(),
  constraints: z.array(z.string()),
  status: z.enum(["draft", "approved", "completed"]),
  revision: z.number().int(),
  createdAt: z.string(),
  approvedBy: z.string().optional(),
  tasks: z.array(TaskSchema),
});

const AssessmentSchema = z.object({
  ready: z.boolean(),
  missing: z.array(z.enum(["goal", "dueDate", "members"])),
  questions: z.array(z.string()),
  normalized: z.object({
    goal: z.string().optional(),
    dueDate: z.string().optional(),
    members: z.array(z.string()),
    constraints: z.array(z.string()),
  }),
});

function planResult(plan: HouseholdPlan, summary: string) {
  return {
    content: [{ type: "text" as const, text: summary }],
    structuredContent: { plan },
  };
}

function toolError(error: unknown) {
  const expected =
    error instanceof PlanNotFoundError ||
    error instanceof PlanConflictError ||
    error instanceof ApprovalRequiredError ||
    error instanceof PlanQualityError ||
    error instanceof InvalidPlanInputError;
  const message = error instanceof Error ? error.message : "An unexpected error occurred.";
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: expected ? message : "Household Ops could not complete that request. Please try again.",
      },
    ],
  };
}

export function createHouseholdOpsServer(service: PlanningService): McpServer {
  const server = new McpServer(
    { name: "household-ops", version: "0.1.0" },
    {
      instructions:
        "Help a household coordinate multi-step goals. Ask focused follow-up questions when the goal, deadline, or responsible people are unknown. Propose a draft first, summarize it, and only call approve_household_plan after the user explicitly confirms. Use stable plan and task IDs from tool results.",
    },
  );

  server.registerTool(
    "assess_household_request",
    {
      title: "Assess a household request",
      description:
        "Check whether a request contains the goal, future deadline, and people needed to create a useful plan. Use the returned questions to collect missing details. This tool does not create or change a plan.",
      inputSchema: z.object({
        goal: z.string().optional(),
        dueDate: z.string().optional(),
        members: z.array(z.string()).optional(),
        constraints: z.array(z.string()).optional(),
      }),
      outputSchema: z.object({ assessment: AssessmentSchema }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async (input) => {
      const assessment = service.assessRequest(input);
      return {
        content: [
          {
            type: "text" as const,
            text: assessment.ready
              ? "The request is ready for a draft plan."
              : assessment.questions.join(" "),
          },
        ],
        structuredContent: { assessment },
      };
    },
  );

  server.registerTool(
    "propose_household_plan",
    {
      title: "Propose a household plan",
      description:
        "Create a reviewable draft plan for a household goal. Extract the complete goal, deadline, people, and constraints in one call. This does not commit or approve the plan.",
      inputSchema: z.object({
        householdId: z.string().min(1).describe("Stable household identifier"),
        goal: z.string().min(5).describe("The outcome the household wants to achieve"),
        dueDate: z.string().describe("ISO 8601 date or date-time supplied by the user"),
        members: z.array(z.string().min(1)).min(1).describe("People available to own tasks"),
        constraints: z.array(z.string()).default([]).describe("Budget, schedule, accessibility, or other limits"),
      }),
      outputSchema: z.object({ plan: PlanSchema }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (input) => {
      try {
        const plan = await service.proposePlan(input);
        return planResult(
          plan,
          `Draft ${plan.id} is ready with ${plan.tasks.length} tasks. Ask the user to review it before approval.`,
        );
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "revise_household_plan",
    {
      title: "Revise a household plan",
      description:
        "Replace a draft with a regenerated version after the user changes the goal, deadline, people, or constraints. The full revised input and reviewed revision are required.",
      inputSchema: z.object({
        planId: z.string().min(1),
        expectedRevision: z.number().int().positive(),
        householdId: z.string().min(1),
        goal: z.string().min(5),
        dueDate: z.string(),
        members: z.array(z.string().min(1)).min(1),
        constraints: z.array(z.string()).default([]),
      }),
      outputSchema: z.object({ plan: PlanSchema }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ planId, expectedRevision, ...input }) => {
      try {
        const plan = await service.revisePlan(planId, expectedRevision, input);
        return planResult(plan, `Draft ${plan.id} is now revision ${plan.revision}. Review it again before approval.`);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "approve_household_plan",
    {
      title: "Approve a household plan",
      description:
        "Commit a draft plan only after the user explicitly approves the displayed revision. Never infer approval from the original request.",
      inputSchema: z.object({
        planId: z.string().min(1),
        approver: z.string().min(1),
        expectedRevision: z.number().int().positive(),
      }),
      outputSchema: z.object({ plan: PlanSchema }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ planId, approver, expectedRevision }) => {
      try {
        const plan = await service.approvePlan(planId, approver, expectedRevision);
        return planResult(plan, `Plan ${plan.id} is approved by ${approver}.`);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "get_household_briefing",
    {
      title: "Get a household briefing",
      description:
        "Retrieve current plans and optionally focus on one person's tasks. Use this for follow-up conversations and cross-session continuity.",
      inputSchema: z.object({
        householdId: z.string().min(1),
        member: z.string().min(1).optional(),
      }),
      outputSchema: z.object({ plans: z.array(PlanSchema) }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    },
    async ({ householdId, member }) => {
      try {
        const plans = await service.getBriefing(householdId, member);
        return {
          content: [
            {
              type: "text" as const,
              text: plans.length === 0 ? "There are no matching plans." : `Found ${plans.length} matching plan(s).`,
            },
          ],
          structuredContent: { plans },
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "complete_household_task",
    {
      title: "Complete a household task",
      description:
        "Mark one task complete in an approved plan. Confirm the referenced task with the user when the conversation is ambiguous.",
      inputSchema: z.object({ planId: z.string().min(1), taskId: z.string().min(1) }),
      outputSchema: z.object({ plan: PlanSchema }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ planId, taskId }) => {
      try {
        const plan = await service.completeTask(planId, taskId);
        return planResult(plan, `Task ${taskId} is complete. Plan status is ${plan.status}.`);
      } catch (error) {
        return toolError(error);
      }
    },
  );

  return server;
}
