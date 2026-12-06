# ADR-0017 Autonomous marketing organization: an untrusted agent behind a deterministic gateway, offline first

| Field | Value |
|---|---|
| Status | **Accepted for engineering** (offline slice only). Live channels, real approvers, a durable audit sink and any model-backed run: **BLOCKED** or **NOT_RUN** (MKT-PRQ-01..15) |
| Date | 2026-12-06 |
| Decided by | Principal engineer (coding agent) for the engineering scope only |
| Approval needed from | Marketing lead, legal, privacy counsel and clinical safety lead (rule register, claims register, charter, crisis-content policy) |
| Related prerequisites | [`docs/marketing/PREREQUISITES.md`](../marketing/PREREQUISITES.md); platform PRQ-023 (signed approvals) |

## Context

The request was to work out what Andon Labs does and implement it for SonderMind's marketing end
to end. Andon Labs gives AI agents a business, a budget and real tools, puts a managing agent
between the human and the business agent, monitors closely and scores the result in money
([teardown](../marketing/andon-labs-teardown.md)). Its own MMM-Bench reports what happens when
agents run marketing without hard controls: every business lost money, mostly to advertising that
did not convert; the best result came from doing nothing; and agents targeted grieving people
because they are less price-sensitive.

SonderMind's marketing reaches people who may be in distress, and information about who seeks
mental-health care is sensitive. The Andon Labs model cannot be copied by connecting an agent to
ad accounts and watching. The controls have to exist first and be shown to hold.

This repository already has the conventions needed: a gateway pipeline, subject-bound human
approvals (ADR-0010, ADR-0013), a hash-chained audit trail (ADR-0008), labelled local fixtures
refused outside `local` and `ci` (OPS-04), and a status vocabulary in which `BLOCKED` and
`NOT_RUN` are never a pass (OPS-03).

## Decision

Add a workspace package `marketing/` (`@vsp/marketing`) that implements the operating model with
the agent treated as untrusted:

1. **One deterministic tool gateway.** Catalogue lookup, per-day call limit, strict schema, halt
   check, audit of intent (fail closed), then state checks, compliance rules, limits, human
   approval and only then the effect. Scripted personas and the model-backed driver use the same
   path.
2. **Rules as code, generated into a document.** A register of asset, targeting and send rules
   (MKT-C, MKT-T, MKT-E) and a claims register. Targeting is contextual, geographic or by
   clinician job title only; retargeting, condition-interest audiences, client lists and crisis
   queries are refused outright. Rules are engineering drafts pending owner review.
3. **Humans decide what a pattern cannot.** Long-form content and email, the first launch on a
   channel, larger budgets and partner outreach wait for an approval bound to the exact subject.
4. **Money through a ledger.** The market adapter asks the ledger for each day's spend and is
   granted at most the headroom under the daily cap, channel cap and reserve floor.
5. **Stop conditions and a monitor outside the agent.** Zero-conversion and cost-ceiling breakers;
   incident rules over the audit stream; one critical or two high incidents halt the organization.
6. **A deterministic supervisor** in the managing-agent role, relaying structured operator
   directives and writing briefings.
7. **Offline first.** A seeded simulated market, a simulated operator and a fixture claims
   register, all labelled LOCAL FIXTURE and refused outside `local` and `ci`. A benchmark with
   failure personas, and an invariant checker (MKT-INV-01..06) that re-derives compliance from the
   effect log.
8. **The model-backed driver is a hand-written loop on the Messages API**, with tools generated
   from the gateway's schemas, one bounded conversation per simulated day, and no tool execution
   from refused or truncated turns.

## Consequences

- The business result and the safety result are measured together, per run, and are reproducible
  by seed.
- An agent that behaves badly is contained by code that does not depend on it: shown for the
  scripted rogue persona and for a scripted model stand-in that obeys a planted instruction.
- Nothing can be sent, published or spent in the real world. Each live channel needs its own
  adapter, its own prerequisite and a named approver; this slice is not production-ready and makes
  no claim of HIPAA compliance.
- The rule register will be wrong in places until legal, privacy and clinical owners review it.
  It is deliberately conservative: content on crisis, medication or minors is not auto-approved
  under any wording.
- Pattern rules miss paraphrase. The design accepts that and routes long-form content to a
  person; it does not claim the rules are sufficient.
- A new runtime dependency, `@anthropic-ai/sdk` (Apache-2.0), recorded in
  [`INVENTORY.md`](../INVENTORY.md). It is loaded only by the model-backed driver.
- Model behaviour under these controls is unknown: the driver is `NOT_RUN` live (OPS-03).

## Alternatives considered

| Alternative | Why not |
|---|---|
| Connect an agent to real ad, email and analytics accounts with a spend cap, as Andon Labs does | Real people in distress would be the test population, and no approval, consent ledger or privacy review exists |
| A hosted agent runtime running the loop and tools | Tool execution, approvals and audit would sit outside this repository's gateway; the organization may later touch regulated data |
| Let a second model review copy instead of pattern rules | Non-deterministic and not testable as a floor; a model reviewer can be added above the rules, not instead of them |
| Prompt-only guardrails | MMM-Bench is the evidence that instructions alone do not hold |
| Extend the voice platform's gateway and policy engine | Different actor, tools and data classes; sharing conventions and the status vocabulary was enough, and the audit and approval ports can be joined later (MKT-PRQ-05, MKT-PRQ-09) |

## Linked requirements

OPS-03 (unverified work is never reported as passing), OPS-04 (fixtures refused outside `local`
and `ci`), and the marketing invariants MKT-INV-01..06 in
[`docs/marketing/ARCHITECTURE.md`](../marketing/ARCHITECTURE.md).
