import { createBedrockTaskGenerator } from "./bedrock-planner.js";
import type { TaskGenerator } from "./planning-service.js";

export interface PlannerConfig {
  kind: "templates" | "bedrock";
  modelId?: string;
  region?: string;
}

export function loadPlannerConfig(env: NodeJS.ProcessEnv = process.env): PlannerConfig {
  const kind = env.PLANNER_PROVIDER?.trim().toLocaleLowerCase() || "templates";
  if (kind === "templates") return { kind };
  if (kind !== "bedrock") throw new Error(`Unsupported PLANNER_PROVIDER: ${kind}`);
  const modelId = env.BEDROCK_MODEL_ID?.trim() || "amazon.nova-micro-v1:0";
  return { kind, modelId, region: env.AWS_REGION?.trim() || "us-east-1" };
}

export function createTaskGenerator(config: PlannerConfig): TaskGenerator | undefined {
  if (config.kind === "templates") return undefined;
  return createBedrockTaskGenerator({ modelId: config.modelId!, region: config.region! });
}
