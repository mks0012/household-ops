import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InMemoryPlanStore } from "../src/store.js";
import { createPlanStore, loadStoreConfig } from "../src/store-factory.js";

describe("store configuration", () => {
  it("uses safe in-memory storage by default", () => {
    const config = loadStoreConfig({});
    assert.deepEqual(config, { kind: "memory" });
    assert.ok(createPlanStore(config) instanceof InMemoryPlanStore);
  });

  it("loads DynamoDB configuration with a default AWS region", () => {
    assert.deepEqual(
      loadStoreConfig({ PLAN_STORE: "dynamodb", DYNAMODB_TABLE: "household-ops-plans" }),
      {
        kind: "dynamodb",
        tableName: "household-ops-plans",
        region: "us-east-1",
      },
    );
  });

  it("rejects incomplete or unknown configuration", () => {
    assert.throws(
      () => loadStoreConfig({ PLAN_STORE: "dynamodb" }),
      /DYNAMODB_TABLE is required/,
    );
    assert.throws(() => loadStoreConfig({ PLAN_STORE: "filesystem" }), /Unsupported PLAN_STORE/);
  });
});
