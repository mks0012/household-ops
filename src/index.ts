import { createServer } from "node:http";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { handlePreviewApi } from "./preview-api.js";
import { createHouseholdOpsServer } from "./mcp-server.js";
import { createTaskGenerator, loadPlannerConfig } from "./planner-factory.js";
import { PlanningService } from "./planning-service.js";
import { handleStaticFile } from "./static-files.js";
import { createPlanStore, loadStoreConfig } from "./store-factory.js";

const port = Number.parseInt(process.env.PORT ?? "8787", 10);
const host = process.env.HOST?.trim() || "127.0.0.1";
const storeConfig = loadStoreConfig();
const plannerConfig = loadPlannerConfig();
const store = createPlanStore(storeConfig);
const service = new PlanningService(store, undefined, createTaskGenerator(plannerConfig));
const mcpHandler = createMcpHandler(() => createHouseholdOpsServer(service), {
  legacy: "stateless",
  responseMode: "auto",
  onerror: (error) => console.error("MCP request failed", error),
});
const handleMcp = toNodeHandler(mcpHandler);

const httpServer = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

  if (url.pathname === "/health" && request.method === "GET") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", service: "household-ops" }));
    return;
  }

  if (await handlePreviewApi(request, response, url, service)) return;

  if (url.pathname === "/mcp") {
    request.method ??= "GET";
    // The SDK's structural request type requires `method`; Node types mark it optional.
    await handleMcp(request as unknown as Parameters<typeof handleMcp>[0], response);
    return;
  }

  if (request.method === "GET" && (await handleStaticFile(url.pathname, response))) return;

  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "Not found", preview: "/", mcpEndpoint: "/mcp" }));
});

httpServer.listen(port, host, () => {
  const baseUrl = `http://${host}:${port}`;
  const storage = storeConfig.kind === "memory"
    ? "Temporary memory — data resets when the server stops"
    : `DynamoDB — ${storeConfig.tableName}`;
  const planner = plannerConfig.kind === "templates"
    ? "Local templates — no AWS planning calls"
    : `Amazon Bedrock — ${plannerConfig.modelId}`;
  console.log([
    "",
    "Household Ops is running",
    `Frontend:    ${baseUrl}/`,
    `MCP endpoint: ${baseUrl}/mcp`,
    `Health check: ${baseUrl}/health`,
    `Storage:      ${storage}`,
    `Planning:     ${planner}`,
    "Stop server:  Ctrl+C",
    "",
  ].join("\n"));
});

async function shutdown(): Promise<void> {
  httpServer.close();
  await mcpHandler.close();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
