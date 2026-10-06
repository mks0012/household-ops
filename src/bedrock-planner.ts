import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import * as z from "zod/v4";
import { PlanQualityError, type ProposePlanInput } from "./domain.js";
import { validateTaskTitles } from "./plan-quality.js";
import type { TaskGenerator } from "./planning-service.js";

const GeneratedPlan = z.object({
  tasks: z.array(z.object({ title: z.string().trim() })).min(4).max(12),
});

const systemPrompt = `You are a meticulous household operations planner.
Return only JSON matching {"tasks":[{"title":"..."}]}.
Generate 4-12 context-specific tasks based on complexity, never a fixed count.
Every task must begin with a concrete action, be independently understandable, and have an observable result.
Cover the supplied deadline and constraints. Do not repeat the goal as filler.
Never use vague phrases such as "complete the main work", "gather what is needed", or "handle remaining items".
People are task owners, never objects, brands, pets, or vehicles.`;

export function createBedrockTaskGenerator(options: {
  modelId: string;
  region: string;
  client?: BedrockRuntimeClient;
}): TaskGenerator {
  const client = options.client ?? new BedrockRuntimeClient({ region: options.region });
  return async (input: ProposePlanInput) => {
    const response = await client.send(
      new ConverseCommand({
        modelId: options.modelId,
        system: [{ text: systemPrompt }],
        messages: [{ role: "user", content: [{ text: JSON.stringify(input) }] }],
        inferenceConfig: { maxTokens: 900, temperature: 0.2 },
      }),
      { abortSignal: AbortSignal.timeout(20_000) },
    );
    const text = response.output?.message?.content?.find((block) => "text" in block)?.text;
    if (!text) throw new PlanQualityError("Bedrock returned no plan content.");
    let decoded: unknown;
    try {
      decoded = JSON.parse(text.replace(/^```json\s*|\s*```$/g, ""));
    } catch {
      throw new PlanQualityError("Bedrock returned a plan that was not valid JSON.");
    }
    const parsed = GeneratedPlan.safeParse(decoded);
    if (!parsed.success) throw new PlanQualityError("Bedrock returned an invalid plan structure.");
    return validateTaskTitles(input, parsed.data.tasks.map((task) => task.title));
  };
}
