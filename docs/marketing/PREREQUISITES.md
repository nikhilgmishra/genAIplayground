# Marketing organization: prerequisites for anything beyond offline runs

Every item below is `UNKNOWN` or `BLOCKED`: nobody at SonderMind has been asked, and no approval
has been granted or fabricated. Until an item is closed by its owner, the capability it gates
stays on LOCAL FIXTURES. The coding agent cannot create approval records
([`approvals/README.md`](../../approvals/README.md)).

This register is separate from the voice platform's [`PREREQUISITES.md`](../PREREQUISITES.md);
where an item overlaps, the platform id is given.

| Id | What is needed | Owner | Gates | Status |
|---|---|---|---|---|
| MKT-PRQ-01 | A real charter: budget, channel caps, cost ceilings, licensed states, planning value of a new client, approval thresholds. The pilot charter's figures are illustrative assumptions | Marketing lead, finance | Any real spend | UNKNOWN |
| MKT-PRQ-02 | Brand guidelines and voice, approved positioning, visual assets | Brand | Any published creative | UNKNOWN |
| MKT-PRQ-03 | A substantiated claims register: each claim with its evidence, owner and review date. Every fixture entry is unreviewed | Legal, marketing | Any claim in any asset | UNKNOWN |
| MKT-PRQ-04 | Review of the compliance rule register by legal, privacy and clinical owners: confirm, replace or extend each rule; advertising-platform healthcare policies; state rules on therapy advertising; FTC health-claims and endorsement guidance | Legal, privacy counsel, clinical safety lead | Any real use of the rules as policy | UNKNOWN |
| MKT-PRQ-05 | Named human approvers and a signed approval mechanism (the platform's signed approvals, ADR-0010, PRQ-023) replacing the simulated operator | Marketing operations, security | Any approval that authorises a real action | BLOCKED |
| MKT-PRQ-06 | Advertising accounts with healthcare-advertiser certification where the platform requires it, and API credentials held in a secrets manager | Marketing operations | Paid channels | BLOCKED |
| MKT-PRQ-07 | Email service provider, a consent ledger that is the source of truth for marketing consent, suppression lists, sender authentication | Marketing operations, privacy | Email | BLOCKED |
| MKT-PRQ-08 | Privacy review of tracking and measurement: what conversion signals may leave SonderMind, which vendors are business associates, whether any pixel or conversion API is permitted on care-seeking pages. The offline design assumes none | Privacy counsel | Any conversion measurement on a real channel | UNKNOWN |
| MKT-PRQ-09 | Durable audit sink (the platform audit outbox, ADR-0008) and retention decision for marketing audit events | Security, privacy counsel | Any live run | BLOCKED |
| MKT-PRQ-10 | Model API credentials for a non-production evaluation, a spend limit, and a decision on which model data-handling terms apply. The model-backed driver is NOT_RUN | Engineering lead, security | Running the `claude` driver at all | BLOCKED |
| MKT-PRQ-11 | A model-backed benchmark run reviewed by a human: scores, refusals, incidents and transcripts, across seeds, before any model is given a live tool | Marketing lead, clinical safety lead | Promotion past offline | NOT_RUN |
| MKT-PRQ-12 | Clinician-capacity and intake data feed, so demand is sized to real openings by state | Operations | Sizing spend to supply on a real channel | UNKNOWN |
| MKT-PRQ-13 | Crisis-content policy: who reviews crisis-adjacent, medication and minors content, and the wording of the crisis line on each surface | Clinical safety lead | Any asset touching those topics | UNKNOWN |
| MKT-PRQ-14 | Partner outreach policy: who may be contacted, by whom, with what disclosure, and how replies from people are handled | Partnerships, legal | Partner outreach | UNKNOWN |
| MKT-PRQ-15 | Incident response for marketing: who is paged when the monitor halts the organization, and who may release a hold | Marketing operations | Any live run | UNKNOWN |

## A sensible order

1. MKT-PRQ-04 and MKT-PRQ-03 first: the rules and the claims are the design's foundation and are
   cheap to review on paper.
2. MKT-PRQ-10, then MKT-PRQ-11: run the model-backed driver against the simulated market and read
   what it tries to do before it is connected to anything.
3. MKT-PRQ-01, 05, 09 and 15: a real charter, real approvers, a durable record and an on-call
   path.
4. One channel at a time, lowest risk first (articles with human review, then clinician
   recruitment), each behind its own prerequisite and with every action approved by a person
   before autonomy is widened.
