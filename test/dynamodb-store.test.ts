import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import {
  DynamoDbPlanStore,
  HOUSEHOLD_CREATED_AT_INDEX,
} from "../src/dynamodb-store.js";
import { PlanConflictError, type HouseholdPlan } from "../src/domain.js";

const plan: HouseholdPlan = {
  id: "plan-1",
  householdId: "home-1",
  goal: "Prepare for guests",
  dueDate: "2026-10-10",
  constraints: ["Keep costs low"],
  status: "draft",
  revision: 1,
  createdAt: "2026-09-29T12:00:00.000Z",
  tasks: [],
};

class FakeDocumentClient {
  readonly commands: unknown[] = [];
  responses: unknown[] = [];

  async send(command: unknown): Promise<unknown> {
    this.commands.push(command);
    const response = this.responses.shift() ?? {};
    if (response instanceof Error) throw response;
    return response;
  }
}

describe("DynamoDbPlanStore", () => {
  it("writes and reads plans using the plan id", async () => {
    const fake = new FakeDocumentClient();
    const store = new DynamoDbPlanStore({
      tableName: "plans",
      client: fake as unknown as DynamoDBDocumentClient,
    });

    await store.create(plan);
    assert.ok(fake.commands[0] instanceof PutCommand);
    assert.deepEqual((fake.commands[0] as PutCommand).input, {
      TableName: "plans",
      Item: plan,
      ConditionExpression: "attribute_not_exists(#id)",
      ExpressionAttributeNames: { "#id": "id" },
    });

    fake.responses.push({ Item: plan });
    assert.deepEqual(await store.get("plan-1"), plan);
    assert.ok(fake.commands[1] instanceof GetCommand);
    assert.deepEqual((fake.commands[1] as GetCommand).input.Key, { id: "plan-1" });
  });

  it("replaces only the expected revision", async () => {
    const fake = new FakeDocumentClient();
    const store = new DynamoDbPlanStore({
      tableName: "plans",
      client: fake as unknown as DynamoDBDocumentClient,
    });
    const updated = { ...plan, revision: 2 };

    await store.replace(updated, 1);
    assert.deepEqual((fake.commands[0] as PutCommand).input, {
      TableName: "plans",
      Item: updated,
      ConditionExpression: "#revision = :expectedRevision",
      ExpressionAttributeNames: { "#revision": "revision" },
      ExpressionAttributeValues: { ":expectedRevision": 1 },
    });

    const conflict = new Error("condition failed");
    conflict.name = "ConditionalCheckFailedException";
    fake.responses.push(conflict);
    await assert.rejects(store.replace({ ...updated, revision: 3 }, 1), PlanConflictError);
  });

  it("queries household plans newest first through the GSI", async () => {
    const fake = new FakeDocumentClient();
    const older = { ...plan, id: "plan-2", createdAt: "2026-09-28T12:00:00.000Z" };
    fake.responses.push(
      { Items: [plan], LastEvaluatedKey: { id: plan.id } },
      { Items: [older] },
    );
    const store = new DynamoDbPlanStore({
      tableName: "plans",
      client: fake as unknown as DynamoDBDocumentClient,
    });

    assert.deepEqual(await store.listForHousehold("home-1"), [plan, older]);
    assert.ok(fake.commands[0] instanceof QueryCommand);
    const input = (fake.commands[0] as QueryCommand).input;
    assert.equal(input.IndexName, HOUSEHOLD_CREATED_AT_INDEX);
    assert.equal(input.ScanIndexForward, false);
    assert.deepEqual(input.ExpressionAttributeValues, { ":householdId": "home-1" });
    assert.equal(fake.commands.length, 2);
    assert.deepEqual((fake.commands[1] as QueryCommand).input.ExclusiveStartKey, { id: plan.id });
  });
});
