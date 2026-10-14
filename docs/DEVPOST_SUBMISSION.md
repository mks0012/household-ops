# Devpost Submission Draft

## Project name

Household Ops

## Primary track

Alexa+

## Elevator pitch

Household Ops is a simulated Alexa+ experience that turns broad household requests into shared, reviewable plans. It creates context-specific tasks with owners and staged deadlines, requires approval before activation, maintains progress, and answers follow-up questions about responsibilities, constraints, and timing.

## What it does

A user supplies a goal, deadline, household members, and practical constraints. Household Ops creates a draft rather than acting immediately. The household can review assignments, approve an exact revision, complete tasks, and request household-wide or person-specific briefings.

The workflow is designed for requests such as preparing for guests, coordinating travel, organizing a move, servicing a vehicle, hosting an event, managing pet care, or completing household maintenance.

## How it works

The application contains a self-hosted MCP server using protocol version `2025-11-25` over Streamable HTTP. Six MCP tools cover request assessment, plan creation, revision, approval, briefings, and task completion. A browser application simulates the Alexa+ conversation while calling the same planning and storage services used by the MCP tools.

The default planner is deterministic and works offline. An optional Amazon Bedrock provider uses Amazon Nova Micro for open-ended plans, validates every generated task, and falls back locally if the provider is unavailable. DynamoDB persistence is also available as an optional deployment mode.

## Why it matters

General assistants can produce lists, but household coordination requires accountability and consent. Household Ops makes responsibilities explicit, preserves constraints, prevents silent activation, and provides a shared source of truth that can continue across conversations.

## Built during the submission period

- MCP `2025-11-25` Streamable HTTP server
- Six planning and progress tools
- Browser-based Alexa+ simulation
- Revision-aware approval safeguards
- Scenario-specific planning and constraint handling
- Conversation and member-specific briefings
- Bedrock provider with validation and fallback
- Optional DynamoDB store and infrastructure template
- Automated protocol, service, storage, simulation, and quality tests

## Product feedback

### Model Context Protocol SDK

Used for the Streamable HTTP server, tool definitions, structured results, schemas, and protocol negotiation.

What worked well: the tool model maps naturally to multi-step planning, and structured content makes stable plan and task identifiers available to clients.

What needs work: end-to-end examples for the newest protocol version and production deployment patterns could be easier to discover in one place.

Onboarding: the basic server was quick to start, while transport behavior and client lifecycle required additional testing.

Would use again: yes. MCP cleanly separates conversational orchestration from the planning domain.

### Amazon Bedrock

Used to implement an optional Amazon Nova Micro task generator through the Bedrock Runtime Converse API.

What worked well: the Converse API has a compact request shape, supports strict token limits, and integrates with the standard AWS SDK credential chain.

What needs work: account entitlement failures returned `ValidationException: Operation not allowed` without enough corrective detail. The account and billing consoles appeared active, making the service-access state difficult to diagnose.

Onboarding: SDK integration was straightforward, but account activation and service entitlement blocked a successful runtime test.

Would use again: yes, after service access is resolved. The application preserves a validated local fallback so the core workflow remains available.

### Amazon DynamoDB

Implemented as an optional persistence provider using on-demand billing, encryption, point-in-time recovery, atomic revision checks, and a household/date index.

What worked well: conditional writes map well to revision-aware approval and conflict prevention.

What needs work: no major SDK issue was found during local mocked testing. A deployed end-to-end test is still pending.

Would use again: yes, for serverless persistence after the hosted environment is finalized.

## Friction log

### Bedrock access remained blocked after paid-plan activation

- Task: run one minimal Amazon Nova Micro inference in `us-east-1`.
- Steps: upgraded the account, verified the payment method and promotional credits, opened Bedrock, selected Nova Micro, and sent a 16-token test prompt.
- Expected: a short model response.
- Actual: `ValidationException: Operation not allowed`; token and latency metrics remained empty.
- Severity: critical for the optional AWS Builder entry; non-blocking for the Alexa+ simulation.
- Workaround: use the validated local planner while keeping the Bedrock provider disabled by default.
- Suggestion: expose the exact account entitlement or activation state in the error and link directly to the corrective account action.

### Support live contact ended without a technical result

- Task: obtain an account-level diagnosis for the Bedrock error.
- Steps: reopened the case, attached the error screenshot, and started live chat.
- Expected: diagnosis, escalation, or corrective instructions.
- Actual: the agent acknowledged the issue and left without a resolution.
- Severity: high.
- Workaround: submitted a written request for escalation to the Bedrock account-entitlement or service-access team.
- Suggestion: require a disposition or escalation owner before a support agent can end an unresolved live contact.

## Mini challenge decision

Do not select AWS Builder until a successful Bedrock or deployed DynamoDB runtime interaction is captured and documented. Do not select Open Source while this repository remains private and unlicensed.

## Final fields still required

- Public YouTube or Vimeo demo URL
- Screenshots
- Confirmed private-repository reviewer access
- Final AWS Builder decision after the Bedrock support outcome
