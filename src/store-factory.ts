import type { PlanStore } from "./domain.js";
import { createDynamoDbPlanStore } from "./dynamodb-store.js";
import { InMemoryPlanStore } from "./store.js";

type Environment = Readonly<Record<string, string | undefined>>;

export type StoreConfig =
  | { kind: "memory" }
  | { kind: "dynamodb"; tableName: string; region: string };

export function loadStoreConfig(environment: Environment = process.env): StoreConfig {
  const kind = environment.PLAN_STORE?.trim().toLocaleLowerCase() || "memory";
  if (kind === "memory") return { kind: "memory" };
  if (kind !== "dynamodb") {
    throw new Error(`Unsupported PLAN_STORE value: ${kind}. Use memory or dynamodb.`);
  }

  const tableName = environment.DYNAMODB_TABLE?.trim();
  if (!tableName) throw new Error("DYNAMODB_TABLE is required when PLAN_STORE=dynamodb.");

  return {
    kind: "dynamodb",
    tableName,
    region: environment.AWS_REGION?.trim() || "us-east-1",
  };
}

export function createPlanStore(config: StoreConfig = loadStoreConfig()): PlanStore {
  if (config.kind === "memory") return new InMemoryPlanStore();
  return createDynamoDbPlanStore(config.tableName, config.region);
}
