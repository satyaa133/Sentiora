import details from "./company.json";

/**
 * Facts only the owner can give (REBUILD_PLAN W4). null = not known yet: pages
 * show a marked placeholder, and scripts/launch-check.mjs stops a build for a
 * public address. Never fill one in with a guess.
 */
export type CompanyField = keyof typeof details;

const COMPANY: Record<CompanyField, string | null> = details;

export const COMPANY_LABELS: Record<CompanyField, string> = {
  legalName: "business name",
  address: "postal address",
  governingCity: "city",
  supportEmail: "support email",
  privacyEmail: "privacy email",
  securityEmail: "security email",
  grievanceOfficer: "grievance officer",
  grievanceEmail: "grievance email",
  aiProviders: "AI providers",
  hosting: "hosting company",
  logAndBackupRetention: "how long logs and backups are kept",
  cancellationTerms: "cancellation terms",
  refundTerms: "refund terms",
  liabilityClause: "liability clause",
  legalReviewedOn: "legal review date",
};

export function companyValue(field: CompanyField): string | null {
  return COMPANY[field]?.trim() || null;
}

/** False until a lawyer has reviewed the legal pages. */
export function legalReviewed(): boolean {
  return companyValue("legalReviewedOn") !== null;
}
