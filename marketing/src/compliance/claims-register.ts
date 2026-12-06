/**
 * Claims register: the only factual claims an asset may make, each with its
 * substantiation status. An asset cites claim ids; the rules engine refuses any
 * claim-shaped phrase that no cited, approved claim covers (MKT-C02, MKT-C11).
 *
 * LOCAL FIXTURE — SYNTHETIC. `FIXTURE_APPROVED` means "treated as approved by the
 * offline simulation only". No claim here has been reviewed by legal, clinical or
 * brand owners; the real register is a prerequisite (MKT-PRQ-03) and the offline guard
 * refuses this one outside `local` and `ci`.
 */
export type ClaimCategory = "insurance" | "access" | "matching" | "licensure" | "provider_ops" | "statistic" | "speed" | "price" | "earnings";

export interface Claim {
  id: string;
  category: ClaimCategory;
  text: string;
  status: "FIXTURE_APPROVED" | "PENDING";
  note: string;
}

export interface ClaimsRegister {
  readonly kind: "local_fixture" | "live";
  get(id: string): Claim | undefined;
  list(): readonly Claim[];
}

const FIXTURE_CLAIMS: readonly Claim[] = [
  { id: "CLM-INS-01", category: "insurance", text: "In-network with many major insurance plans; coverage varies by plan.", status: "FIXTURE_APPROVED", note: "Must appear with a coverage qualifier (MKT-C11)." },
  { id: "CLM-ACCESS-01", category: "access", text: "In-person and video sessions are available.", status: "FIXTURE_APPROVED", note: "Availability varies by state." },
  { id: "CLM-MATCH-01", category: "matching", text: "We match you with a licensed clinician based on your needs and preferences.", status: "FIXTURE_APPROVED", note: "" },
  { id: "CLM-LIC-01", category: "licensure", text: "Clinicians are licensed in the state where they practise.", status: "FIXTURE_APPROVED", note: "" },
  { id: "CLM-PROV-01", category: "provider_ops", text: "We handle credentialing, billing and scheduling tools for clinicians.", status: "FIXTURE_APPROVED", note: "" },
  { id: "CLM-PROV-02", category: "provider_ops", text: "Clinicians set their own schedule and caseload.", status: "FIXTURE_APPROVED", note: "" },
  { id: "CLM-STAT-01", category: "statistic", text: "A share of clients report improvement within a number of sessions.", status: "PENDING", note: "No substantiation file exists; any statistic is refused until one does." },
  { id: "CLM-SPEED-01", category: "speed", text: "Many clients are offered a first appointment within days.", status: "PENDING", note: "Depends on live capacity data per state." },
  { id: "CLM-PRICE-01", category: "price", text: "Typical out-of-pocket cost per session.", status: "PENDING", note: "Price claims need finance and legal sign-off." },
  { id: "CLM-EARN-01", category: "earnings", text: "Typical clinician reimbursement per session.", status: "PENDING", note: "Earnings claims need finance and legal sign-off." },
];

export function fixtureClaimsRegister(): ClaimsRegister {
  const byId = new Map(FIXTURE_CLAIMS.map((c) => [c.id, c]));
  return { kind: "local_fixture", get: (id) => byId.get(id), list: () => FIXTURE_CLAIMS };
}
