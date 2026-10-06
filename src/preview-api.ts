import type { IncomingMessage, ServerResponse } from "node:http";
import * as z from "zod/v4";
import { ApprovalRequiredError, InvalidPlanInputError, PlanConflictError, PlanNotFoundError, PlanQualityError } from "./domain.js";
import type { PlanningService } from "./planning-service.js";

const MAX_BODY_BYTES = 64 * 1024;
const PlanInput = z.object({
  householdId: z.string().trim().min(1).max(80), goal: z.string().trim().min(5).max(500),
  dueDate: z.string().trim().min(1).max(40), members: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
  constraints: z.array(z.string().trim().max(200)).max(12).default([]),
});
const ApprovalInput = z.object({ approver: z.string().trim().min(1).max(80), expectedRevision: z.number().int().positive() });

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

async function body(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > MAX_BODY_BYTES) throw new Error("Request body is too large.");
    chunks.push(buffer);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}

function statusFor(error: unknown): number {
  if (error instanceof PlanNotFoundError) return 404;
  if (error instanceof PlanConflictError) return 409;
  if (error instanceof ApprovalRequiredError || error instanceof InvalidPlanInputError || error instanceof PlanQualityError || error instanceof z.ZodError || error instanceof SyntaxError) return 400;
  return 500;
}

export async function handlePreviewApi(request: IncomingMessage, response: ServerResponse, url: URL, service: PlanningService): Promise<boolean> {
  if (!url.pathname.startsWith("/api/preview/")) return false;
  try {
    if (request.method === "POST" && url.pathname === "/api/preview/plans") {
      json(response, 201, { plan: await service.proposePlan(PlanInput.parse(await body(request))) });
      return true;
    }
    if (request.method === "GET" && url.pathname === "/api/preview/plans") {
      const householdId = url.searchParams.get("householdId")?.trim();
      if (!householdId) { json(response, 400, { error: "householdId is required." }); return true; }
      const member = url.searchParams.get("member")?.trim() || undefined;
      json(response, 200, { plans: await service.getBriefing(householdId, member) });
      return true;
    }
    const approval = url.pathname.match(/^\/api\/preview\/plans\/([^/]+)\/approve$/);
    if (request.method === "POST" && approval) {
      const input = ApprovalInput.parse(await body(request));
      const plan = await service.approvePlan(decodeURIComponent(approval[1]!), input.approver, input.expectedRevision);
      json(response, 200, { plan }); return true;
    }
    const task = url.pathname.match(/^\/api\/preview\/plans\/([^/]+)\/tasks\/([^/]+)\/complete$/);
    if (request.method === "POST" && task) {
      const plan = await service.completeTask(decodeURIComponent(task[1]!), decodeURIComponent(task[2]!));
      json(response, 200, { plan }); return true;
    }
    json(response, 404, { error: "Preview API route not found." });
    return true;
  } catch (error) {
    const status = statusFor(error);
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : undefined;
    json(response, status, { error: status < 500 ? message : "Household Ops could not complete that request." });
    return true;
  }
}
