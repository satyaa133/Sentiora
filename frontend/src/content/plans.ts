/**
 * Beta prices and limits (REBUILD_PLAN D19). L1 moves them into the `plans`
 * table and enforces them; until then nothing is charged. List only what exists.
 */
export type PaidPlanId = "student" | "plus" | "pro";
export type BillingInterval = "monthly" | "yearly";

export interface Plan {
  id: "free" | PaidPlanId;
  name: string;
  who: string;
  /** Rupees, taxes not included; null for Free. */
  price: Record<BillingInterval, number> | null;
  aiAnswers: string;
  aiSummaries: string;
  saves: string;
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    who: "For trying Sentiora and light reading.",
    price: null,
    aiAnswers: "10 a day",
    aiSummaries: "15 a day",
    saves: "500",
  },
  {
    id: "student",
    name: "Student",
    who: "For verified college students.",
    price: { monthly: 99, yearly: 999 },
    aiAnswers: "60 a day",
    aiSummaries: "100 a day",
    saves: "Unlimited",
  },
  {
    id: "plus",
    name: "Plus",
    who: "For people who read every day.",
    price: { monthly: 249, yearly: 2499 },
    aiAnswers: "100 a day",
    aiSummaries: "150 a day",
    saves: "Unlimited",
  },
  {
    id: "pro",
    name: "Pro",
    who: "For heavy research and work.",
    price: { monthly: 599, yearly: 5999 },
    aiAnswers: "300 a day, fair use",
    aiSummaries: "Fair use",
    saves: "Unlimited",
  },
];

/** In every plan, including Free. */
export const IN_EVERY_PLAN = [
  "Unlimited instant answers and search",
  "Answers linked to their sources",
  "Export your saves and delete your data",
];

export function rupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** What a year costs less than twelve months. */
export function yearlySaving(price: Record<BillingInterval, number>): number {
  return price.monthly * 12 - price.yearly;
}
