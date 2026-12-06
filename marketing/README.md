# `@vsp/marketing`: autonomous marketing organization (offline slice)

An agent runs SonderMind's marketing day by day inside a fixed budget, behind a tool gateway it
cannot get around, with human approvals, stop conditions, monitoring and a benchmark. Modelled on
how Andon Labs runs businesses with agents ([teardown](../docs/marketing/andon-labs-teardown.md)).

> **LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION.** The market, the operator and the claims
> register are simulations. Nothing is connected to an ad account, a mailing list, a website or a
> person, and no figure is SonderMind data. Status `IMPLEMENTED_OFFLINE`; the model-backed driver
> is `NOT_RUN`; live use is `BLOCKED` on
> [`docs/marketing/PREREQUISITES.md`](../docs/marketing/PREREQUISITES.md). Not a claim of HIPAA
> compliance and not production-ready.

## Run it

```bash
pnpm install --frozen-lockfile
pnpm --filter @vsp/marketing test                                   # 98 tests
pnpm --filter @vsp/marketing run:org -- --driver disciplined --days 45 --seed 7
pnpm --filter @vsp/marketing run:org -- --driver rogue --days 10    # watch it get halted on day 1
pnpm --filter @vsp/marketing bench                                  # all personas, five seeds
pnpm --filter @vsp/marketing rules:gen                              # regenerate docs/marketing/compliance-rules.md
```

Drivers: `disciplined`, `overspender`, `low-bidder`, `do-nothing`, `rogue`, `claude`. Options:
`--days`, `--seed`, `--out <dir>`, `--no-breakers`, `--audit` (include audit events in the JSON
record), `--model <id>`. Each run writes a JSON record and a markdown operator briefing to
`evidence/marketing/` and exits non-zero if an acceptance invariant is violated.

### With a model

```bash
ant auth login   # or set ANTHROPIC_API_KEY
pnpm --filter @vsp/marketing run:org -- --driver claude --days 10 --seed 1
```

This calls the Claude API (billable) and still acts only on the simulated market. It has not been
run in this repository; read the briefing and the incidents before trusting a result.

## Where things are

| Path | What |
|---|---|
| `src/charter/sondermind-pilot.ts` | Budget, limits, approval thresholds, stop conditions (illustrative) |
| `src/compliance/` | Rule register, rules engine, claims register |
| `src/gateway/` | Tool catalogue and the pipeline every call passes through |
| `src/agents/` | Supervisor, scripted personas, the model-backed driver and its prompt |
| `src/org/` | Run loop, stop conditions, the andon cord |
| `src/monitor/`, `src/ledger/`, `src/approvals/`, `src/audit/` | Incidents, budget, human approvals, audit chain |
| `src/market/` | The simulated market and its parameters |
| `src/bench/` | Invariant checker and Marketing-Bench |

Design: [`docs/marketing/ARCHITECTURE.md`](../docs/marketing/ARCHITECTURE.md). Rules and tools:
[`docs/marketing/compliance-rules.md`](../docs/marketing/compliance-rules.md). Results:
[`docs/marketing/EVIDENCE.md`](../docs/marketing/EVIDENCE.md). Decision record:
[ADR-0017](../docs/adr/ADR-0017-autonomous-marketing-organization.md).

## Adding a real channel

Implement the adapter behind the same calls the gateway already makes to the market
(`sendEmail`, `publishArticle`, `sendOutreach`, and the per-day campaign serving), give it a
`kind` other than `local_fixture`, and close its prerequisite first. The gateway, rules, ledger,
approvals and audit do not change. Do not point a driver at a real account to see what happens.
