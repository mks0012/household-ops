import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryTransport, type JSONRPCMessage } from "@modelcontextprotocol/server";
import type { HouseholdPlan } from "../src/domain.js";
import { createHouseholdOpsServer } from "../src/mcp-server.js";
import { PlanningService } from "../src/planning-service.js";
import { InMemoryPlanStore } from "../src/store.js";

type RpcResponse = {
  id: number;
  result?: unknown;
  error?: { code: number; message: string };
};

type ToolResult = {
  isError?: boolean;
  content: Array<{ type: string; text?: string }>;
  structuredContent?: {
    plan?: HouseholdPlan;
    plans?: HouseholdPlan[];
    assessment?: { ready: boolean; missing: string[]; questions: string[] };
  };
};

async function connectedServer() {
  const service = new PlanningService(
    new InMemoryPlanStore(),
    () => new Date("2026-10-02T10:00:00.000Z"),
  );
  const server = createHouseholdOpsServer(service);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const pending = new Map<number, (response: RpcResponse) => void>();
  let id = 0;

  clientTransport.onmessage = (message: JSONRPCMessage) => {
    const response = message as RpcResponse;
    if (typeof response.id === "number") pending.get(response.id)?.(response);
  };

  await server.connect(serverTransport);
  await clientTransport.start();

  const request = async (method: string, params: Record<string, unknown> = {}) => {
    const requestId = ++id;
    const response = new Promise<RpcResponse>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`MCP request timed out: ${method}`)), 2_000);
      pending.set(requestId, (value) => {
        clearTimeout(timer);
        pending.delete(requestId);
        resolve(value);
      });
    });
    await clientTransport.send({ jsonrpc: "2.0", id: requestId, method, params });
    const value = await response;
    assert.equal(value.error, undefined);
    return value.result;
  };

  return { server, clientTransport, request };
}

describe("MCP protocol integration", () => {
  it("negotiates 2025-11-25 and completes the guarded planning workflow", async () => {
    const { server, clientTransport, request } = await connectedServer();
    try {
      const initialized = await request("initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "household-ops-test", version: "1.0.0" },
      }) as { protocolVersion: string; serverInfo: { name: string } };
      assert.equal(initialized.protocolVersion, "2025-11-25");
      assert.equal(initialized.serverInfo.name, "household-ops");
      await clientTransport.send({ jsonrpc: "2.0", method: "notifications/initialized" });

      const listed = await request("tools/list") as { tools: Array<{ name: string }> };
      assert.deepEqual(
        listed.tools.map((tool) => tool.name).sort(),
        [
          "approve_household_plan",
          "assess_household_request",
          "complete_household_task",
          "get_household_briefing",
          "propose_household_plan",
          "revise_household_plan",
        ],
      );

      const assessed = await request("tools/call", {
        name: "assess_household_request",
        arguments: { goal: "Prepare for my grandparents to visit" },
      }) as ToolResult;
      assert.equal(assessed.structuredContent?.assessment?.ready, false);
      assert.deepEqual(assessed.structuredContent?.assessment?.missing, ["dueDate", "members"]);
      assert.match(assessed.content[0]?.text ?? "", /finished/i);

      const emptyBriefing = await request("tools/call", {
        name: "get_household_briefing",
        arguments: { householdId: "mcp-home" },
      }) as ToolResult;
      assert.deepEqual(emptyBriefing.structuredContent?.plans, []);

      const proposed = await request("tools/call", {
        name: "propose_household_plan",
        arguments: {
          householdId: "mcp-home",
          goal: "Prepare for my grandparents to visit",
          dueDate: "2026-10-12",
          members: ["Jim", "Priya"],
          constraints: ["Finish noisy work before 7 PM"],
        },
      }) as ToolResult;
      const draft = proposed.structuredContent?.plan;
      assert.ok(draft);
      assert.equal(draft.status, "draft");
      assert.ok(draft.tasks.length >= 6);

      const blocked = await request("tools/call", {
        name: "complete_household_task",
        arguments: { planId: draft.id, taskId: draft.tasks[0]!.id },
      }) as ToolResult;
      assert.equal(blocked.isError, true);
      assert.match(blocked.content[0]?.text ?? "", /Approve the plan/i);

      const approvedResult = await request("tools/call", {
        name: "approve_household_plan",
        arguments: { planId: draft.id, approver: "Jim", expectedRevision: draft.revision },
      }) as ToolResult;
      const approved = approvedResult.structuredContent?.plan;
      assert.ok(approved);
      assert.equal(approved.status, "approved");
      assert.equal(approved.approvedBy, "Jim");

      const completedResult = await request("tools/call", {
        name: "complete_household_task",
        arguments: { planId: approved.id, taskId: approved.tasks[0]!.id },
      }) as ToolResult;
      assert.equal(completedResult.structuredContent?.plan?.tasks[0]?.status, "completed");

      const briefingResult = await request("tools/call", {
        name: "get_household_briefing",
        arguments: { householdId: "mcp-home", member: "Jim" },
      }) as ToolResult;
      const briefings = briefingResult.structuredContent?.plans;
      assert.equal(briefings?.length, 1);
      assert.ok(briefings?.[0]?.tasks.every((task) => task.owner === "Jim"));
    } finally {
      await clientTransport.close();
      await server.close();
    }
  });
});
