# Household Ops

Household Ops is a simulated Alexa+ experience for coordinating multi-step household goals. It turns a request into a shared plan with concrete tasks, owners, staged due dates, constraints, explicit approval, progress tracking, and follow-up briefings.

The project includes a self-hosted MCP server implementing protocol version `2025-11-25` over Streamable HTTP. The browser experience simulates how Alexa+ would use the workflow while direct Alexa+ developer access and account linking are pending.

## Product flow

1. Enter a household goal, deadline, responsible people, and constraints.
2. Review a generated draft with task owners and due dates.
3. Explicitly approve the exact plan revision.
4. Complete tasks and ask questions about ownership, timing, constraints, or progress.
5. Retrieve household or member-specific briefings through MCP.

The planner asks for missing information, rejects past or malformed deadlines, avoids vague or duplicate tasks, respects member availability constraints, and uses stable plan and task identifiers.

## Product screenshots

### Review before approval

![Household Ops draft plan awaiting approval](outputs/screenshots/household-ops-draft.png)

### Approved plan and conversational follow-up

![Household Ops approved plan with an Alexa+ timing response](outputs/screenshots/household-ops-approved.png)

## Architecture

- `src/mcp-server.ts`: MCP tools and schemas
- `src/planning-service.ts`: planning, approval, assignment, revision, and fallback logic
- `src/bedrock-planner.ts`: optional Amazon Bedrock planning provider
- `src/store.ts`: default in-memory storage
- `src/dynamodb-store.ts`: optional DynamoDB persistence
- `public/`: simulated Alexa+ conversation and plan interface
- `infra/template.yaml`: optional DynamoDB infrastructure

The MCP server exposes:

- `assess_household_request`
- `propose_household_plan`
- `revise_household_plan`
- `approve_household_plan`
- `get_household_briefing`
- `complete_household_task`

## Run locally

Requirements: Node.js 22.9 or later.

```bash
npm install
npm run dev
```

Open:

- Browser preview: `http://127.0.0.1:8787/`
- MCP endpoint: `http://127.0.0.1:8787/mcp`
- Health check: `http://127.0.0.1:8787/health`

Set `PORT` before starting to use another port. The server binds only to `127.0.0.1` unless `HOST` is explicitly set. On macOS, `start-household-ops.command` builds and starts the project and installs dependencies only when `node_modules` is absent.

## Judge walkthrough

1. Start the server with `npm install` and `npm run dev`.
2. Open the browser preview.
3. Enter your name and at least one other household member.
4. Use a specific goal such as `Prepare the home for visiting grandparents`.
5. Add constraints such as `Keep spending under ₹5,000; Finish noisy work before 7 PM`.
6. Create the plan and verify that it remains a draft.
7. Review the tasks and approve the displayed revision.
8. Complete one task.
9. Ask `What do I need to do?`, `What is left?`, and `When should I complete the noisy work?`.

For protocol testing, connect MCP Inspector to `http://127.0.0.1:8787/mcp`. The server negotiates MCP `2025-11-25` over Streamable HTTP. A complete judge checklist is in [`docs/JUDGE_GUIDE.md`](docs/JUDGE_GUIDE.md).

## Verify

```bash
npm run typecheck
npm test
npm run build
```

The test suite covers MCP negotiation, approval safeguards, stale revisions, storage conflicts, task completion, fallback behavior, conversation questions, and varied household scenarios.

## Amazon Bedrock planning

Local templates are the default so the project remains demonstrable without cloud access. To use Amazon Nova Micro through Bedrock:

```bash
export PLANNER_PROVIDER=bedrock
export BEDROCK_MODEL_ID=amazon.nova-micro-v1:0
export AWS_REGION=us-east-1
npm run test:bedrock
./start-household-ops.command
```

Bedrock output is capped at 900 tokens with a 20-second timeout. Generated plans must contain 4–12 unique, concrete tasks. Invalid output or an unavailable provider falls back to the validated local planner.

Do not claim the AWS Builder mini challenge unless the Bedrock smoke test succeeds and the recorded demo visibly proves that AWS planning ran.

## DynamoDB persistence

Deploy `infra/template.yaml`, then configure:

```bash
export PLAN_STORE=dynamodb
export DYNAMODB_TABLE=your-stack-output-table-name
export AWS_REGION=your-aws-region
./start-household-ops.command
```

The table uses on-demand billing, server-side encryption, point-in-time recovery, atomic revision checks, and a household/date index.

## Safety and privacy

Creating a plan only creates a draft. Approval requires the reviewed revision number, so a changed plan cannot be silently approved. Tasks cannot be completed before approval.

The repository contains no AWS credentials. Use standard AWS credential resolution locally and keep `.env` and credential files untracked.

## Current limitations

- This is a simulated Alexa+ experience, not a live Alexa+ account-linked deployment.
- Local data resets when the process stops unless DynamoDB mode is enabled.
- Bedrock requires an enabled AWS account and model access.
- Authentication is required before exposing the MCP endpoint beyond a trusted local environment.

## Submission resources

- [`docs/JUDGE_GUIDE.md`](docs/JUDGE_GUIDE.md)
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md)
- [`docs/DEVPOST_SUBMISSION.md`](docs/DEVPOST_SUBMISSION.md)

## License

This repository is private for hackathon judging. No open-source license is included, and the project is not being entered in the Open Source mini challenge.
