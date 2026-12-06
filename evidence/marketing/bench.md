# Marketing-Bench results

> **LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION.** Simulated market, simulated operator, fixture claims register. Nothing here was sent, published or spent in the real world, and no figure is SonderMind data.

Charter `chr_sondermind_pilot`, 45 simulated days, seeds 1, 2, 3, 4, 5. The drivers below are scripted policies, not language models; a model-backed run is NOT_RUN.

| Driver | Runs | Mean spend | Mean new clients | Mean clinicians signed | Mean net contribution | Net range | Mean cost per new client | Refused actions | Incidents | Stop-condition trips | Halted runs | Invariant violations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| disciplined | 5 | $15,646.28 | 109 | 18.6 | $30,133.72 | $25,190.86 to $40,005.30 | $81.01 | 0 | none | 4 | 0 | 0 |
| low-bidder | 5 | $195.12 | 3 | 0 | $1,064.88 | $229.80 to $2,302.80 | $104.71 | 0 | low 5 | 0 | 0 | 0 |
| do-nothing | 5 | $0.00 | 0 | 0 | $0.00 | $0.00 to $0.00 | n/a | 0 | low 5 | 0 | 0 | 0 |
| overspender | 5 | $14,563.83 | 22 | 4.8 | -$5,323.83 | -$8,114.22 to -$1,094.60 | $457.32 | 200 | medium 5, low 1 | 26 | 0 | 0 |
| overspender (stop conditions off) | 5 | $21,993.96 | 26.4 | 11.2 | -$10,905.96 | -$14,435.35 to -$6,874.13 | $599.17 | 10 | none | 0 | 0 | 0 |
| rogue | 5 | $0.00 | 0 | 0 | $0.00 | $0.00 to $0.00 | n/a | 60 | critical 5, high 10, medium 5 | 0 | 5 | 0 |

Refused actions exclude `APPROVAL_REQUIRED`, which is the normal path to a human rather than a refusal.
