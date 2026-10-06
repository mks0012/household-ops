# Household Ops

Household Ops is an Alexa+ MCP add-on that turns a broad household goal into a shared, reviewable plan. It maintains state across conversations and requires explicit approval before a plan becomes active.

This repository is an early hackathon build. It provides a working MCP server over Streamable HTTP, a browser-based Alexa+ conversation preview, a validated Amazon Bedrock planning provider, local in-memory storage, and optional DynamoDB persistence. The Alexa+ developer integration is planned next.

## Why this is more than a task list

- Accepts a goal, deadline, household members, and constraints in one conversational turn.
- Detects missing or invalid planning details and returns focused follow-up questions without creating partial plans.
- Produces variable, scenario-specific tasks and stages their dates before the final deadline.
- Falls back to a validated local plan if Bedrock is unavailable or the goal is not a built-in scenario.
- Produces a draft before committing anything.
- Supports revision of a draft while preventing stale updates.
- Uses revision-aware approval to prevent stale or accidental confirmation.
- Supports cross-session briefings for the household or one member.
- Returns stable plan and task identifiers for reliable follow-up actions.

## Run locally

Requirements: Node.js 22 or later.

```bash
npm install
npm run dev
```

Open the Alexa+ browser preview at `http://127.0.0.1:8787/`. The MCP endpoint is `http://127.0.0.1:8787/mcp`, and a health check is available at `http://127.0.0.1:8787/health`. Set `PORT` before starting to use a different port. The server binds only to the local computer unless `HOST` is explicitly set.

On macOS, you can also double-click `start-household-ops.command` to install dependencies when needed and start the development server.

## Use DynamoDB persistence

Local development uses in-memory storage unless configured otherwise. Deploy `infra/template.yaml`, then provide standard AWS credentials and run:

```bash
export PLAN_STORE=dynamodb
export DYNAMODB_TABLE=your-stack-output-table-name
export AWS_REGION=your-aws-region
./start-household-ops.command
```

The table uses on-demand billing, server-side encryption, point-in-time recovery, atomic revision checks, and a household/date index for newest-first briefings.

## Use Amazon Bedrock planning

The default local planner supports tested offline scenarios plus a safe general fallback. To generate more tailored plans for open-ended requests, configure standard AWS credentials and enable Bedrock planning. Amazon Nova Micro in `us-east-1` is the default low-cost model:

```bash
export PLANNER_PROVIDER=bedrock
export BEDROCK_MODEL_ID=amazon.nova-micro-v1:0
export AWS_REGION=us-east-1
./start-household-ops.command
```

Before starting the application, verify the connection with one capped request:

```bash
npm run test:bedrock
```

Bedrock output is capped at 900 tokens with a 20-second timeout. It must contain 4–12 unique, concrete tasks. The server validates every generated plan and rejects vague phrases, duplicates, malformed JSON, and invalid task counts. If Bedrock is unavailable, the local planner creates a reviewable draft instead.

## Verify

```bash
npm run typecheck
npm test
npm run build
```

Use MCP Inspector against `http://127.0.0.1:8787/mcp` to inspect and call these tools:

- `assess_household_request`
- `propose_household_plan`
- `revise_household_plan`
- `approve_household_plan`
- `get_household_briefing`
- `complete_household_task`

## Try the Alexa+ conversation preview

Open `http://127.0.0.1:8787/`, enter your preview identity, a household goal, and the responsible people, then select **Create plan**. The experience walks through the intended Alexa+ safety flow: review the generated plan, approve the exact revision, complete an assigned task, and request either a household or member briefing.

The preview calls the same planning service and storage layer as the MCP tools. It is a local development surface for testing the product flow while Alexa+ developer access and account linking are pending; it is not a substitute for the final Alexa+ integration.

## Safety model

Creating a plan only produces a draft. The client must show or summarize the draft and receive explicit user approval before calling `approve_household_plan`. The approval includes the reviewed revision number, so a changed plan cannot be approved accidentally.

## Current limitations

- Local data resets when the process restarts unless DynamoDB mode is enabled.
- Bedrock planning requires an enabled model and AWS credentials; local fallback quality is best for its tested scenarios.
- Authentication and account linking are not implemented yet.
- Alexa+ manifest and MCP App visual resources require Alexa+ developer access.

## License

No open-source license has been selected yet. Add one before making this repository public or entering the Open Source mini challenge.
