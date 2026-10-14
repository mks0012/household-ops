# Demo Script

Target length: 2 minutes 35 seconds.

## 0:00–0:20 — Problem

Household plans often begin as vague requests and turn into missed responsibilities. Household Ops gives a simulated Alexa+ experience enough structure to turn one request into an accountable, shared plan.

Show the empty application and briefly identify the conversation and shared-plan areas.

## 0:20–0:55 — Create a useful draft

Enter:

- Goal: `Prepare the home for visiting grandparents`
- People: `Manoj, Priya`
- A future due date
- Constraints: `Keep spending under ₹5,000; Finish noisy work before 7 PM`

Create the plan. Point out the variable task count, specific assignments, staged dates, and visible constraints.

## 0:55–1:20 — Approval safeguard

Explain that tasks cannot be completed while the plan is a draft. Review the assignments, then approve the displayed revision. Mention that stale revisions are rejected.

## 1:20–1:50 — Conversation and progress

Ask:

- `What do I need to do?`
- `When should I complete the noisy work?`

Complete one task, then ask `What is left?` to show stateful progress.

## 1:50–2:15 — MCP implementation

Show MCP Inspector connected to `/mcp`. Display the six tools and one successful call. State that the server negotiates MCP `2025-11-25` over Streamable HTTP.

## 2:15–2:35 — Architecture and close

Show the architecture slide or repository tree: browser simulation, planning service, MCP server, local fallback, optional Bedrock planning, and optional DynamoDB persistence.

Close with: Household Ops turns broad household intentions into shared, reviewable commitments without silently acting on behalf of the family.

Do not show AWS credentials, account numbers, support cases, email addresses, or billing pages in the recording.
