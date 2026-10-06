import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { PlanConflictError, type HouseholdPlan, type PlanStore } from "./domain.js";

export const HOUSEHOLD_CREATED_AT_INDEX = "householdId-createdAt-index";

export interface DynamoDbPlanStoreOptions {
  tableName: string;
  client: DynamoDBDocumentClient;
}

export class DynamoDbPlanStore implements PlanStore {
  private readonly tableName: string;
  private readonly client: DynamoDBDocumentClient;

  constructor(options: DynamoDbPlanStoreOptions) {
    this.tableName = options.tableName;
    this.client = options.client;
  }

  async create(plan: HouseholdPlan): Promise<void> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: plan,
          ConditionExpression: "attribute_not_exists(#id)",
          ExpressionAttributeNames: { "#id": "id" },
        }),
      );
    } catch (error) {
      this.rethrowConflict(error, plan.id);
    }
  }

  async replace(plan: HouseholdPlan, expectedRevision: number): Promise<void> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: plan,
          ConditionExpression: "#revision = :expectedRevision",
          ExpressionAttributeNames: { "#revision": "revision" },
          ExpressionAttributeValues: { ":expectedRevision": expectedRevision },
        }),
      );
    } catch (error) {
      this.rethrowConflict(error, plan.id);
    }
  }

  async get(planId: string): Promise<HouseholdPlan | undefined> {
    const response = await this.client.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { id: planId },
        ConsistentRead: true,
      }),
    );
    return response.Item as HouseholdPlan | undefined;
  }

  async listForHousehold(householdId: string): Promise<HouseholdPlan[]> {
    const plans: HouseholdPlan[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const response = await this.client.send(
        new QueryCommand({
        TableName: this.tableName,
        IndexName: HOUSEHOLD_CREATED_AT_INDEX,
        KeyConditionExpression: "householdId = :householdId",
        ExpressionAttributeValues: { ":householdId": householdId },
        ScanIndexForward: false,
          ExclusiveStartKey: startKey,
        }),
      );
      plans.push(...((response.Items ?? []) as HouseholdPlan[]));
      startKey = response.LastEvaluatedKey;
    } while (startKey);
    return plans;
  }

  private rethrowConflict(error: unknown, planId: string): never {
    if (error instanceof Error && error.name === "ConditionalCheckFailedException") {
      throw new PlanConflictError(`Plan ${planId} changed before the update could be saved.`);
    }
    throw error;
  }
}

export function createDynamoDbPlanStore(tableName: string, region: string): DynamoDbPlanStore {
  const lowLevelClient = new DynamoDBClient({ region });
  const documentClient = DynamoDBDocumentClient.from(lowLevelClient, {
    marshallOptions: { removeUndefinedValues: true },
  });
  return new DynamoDbPlanStore({ tableName, client: documentClient });
}
