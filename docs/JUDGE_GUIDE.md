# Judge Guide

## Requirements

- Node.js 22.9 or later
- npm
- A modern browser

AWS credentials are not required for the default local demonstration.

## Start

```bash
npm install
npm run dev
```

The terminal prints the browser, MCP, and health-check URLs. The default browser URL is `http://127.0.0.1:8787/`.

## Browser test

Use:

- Name: `Manoj`
- Goal: `Prepare the home for visiting grandparents`
- Due date: any future date
- People: `Manoj, Priya`
- Constraints: `Keep spending under ₹5,000; Finish noisy work before 7 PM`

Expected behavior:

1. The application creates a draft with specific tasks, owners, and staged dates.
2. Task-completion controls remain disabled while the plan is a draft.
3. Approval activates the reviewed plan revision.
4. Completing a task updates progress without creating a second plan.
5. `What do I need to do?` uses the entered preview identity.
6. `When should I complete the noisy work?` cites the recorded timing constraint.
7. `What is left?` lists only pending tasks.

## MCP test

Connect MCP Inspector to `http://127.0.0.1:8787/mcp` and initialize with protocol version `2025-11-25`.

Recommended sequence:

1. `assess_household_request` with only a goal; verify that it asks for the missing deadline and members.
2. `propose_household_plan`; retain the returned plan ID and revision.
3. Try `complete_household_task` before approval; verify that it is rejected.
4. `approve_household_plan` with the exact revision.
5. `complete_household_task` with a returned task ID.
6. `get_household_briefing` with the household ID and an optional member.

## Automated verification

```bash
npm run typecheck
npm test
```

## Optional AWS test

Configure standard AWS credentials and run:

```bash
export PLANNER_PROVIDER=bedrock
export BEDROCK_MODEL_ID=amazon.nova-micro-v1:0
export AWS_REGION=us-east-1
npm run test:bedrock
```

If the Bedrock smoke test fails, use the default local planner. The Alexa+ simulation and MCP workflow remain testable without AWS.
