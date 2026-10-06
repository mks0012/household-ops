import { createBedrockTaskGenerator } from "../src/bedrock-planner.js";

const region = process.env.AWS_REGION?.trim() || "us-east-1";
const modelId = process.env.BEDROCK_MODEL_ID?.trim() || "amazon.nova-micro-v1:0";
const generate = createBedrockTaskGenerator({ region, modelId });
const due = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

const tasks = await generate({
  householdId: "bedrock-smoke-test",
  goal: "Prepare the home for visiting grandparents",
  dueDate: due,
  members: ["Manoj", "Priya"],
  constraints: ["Finish noisy work before 7 PM", "Keep spending under ₹5,000"],
});

console.log(`Bedrock returned ${tasks.length} validated tasks using ${modelId} in ${region}:`);
tasks.forEach((task, index) => console.log(`${index + 1}. ${task}`));
