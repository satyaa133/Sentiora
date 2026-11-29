import type { BillingInterval, PaidPlanId } from "../content/plans";
import apiClient from "./apiClient";

/** Join the waitlist for a paid plan; joining again changes the choice. */
export async function joinWaitlist(plan: PaidPlanId, interval: BillingInterval): Promise<void> {
  await apiClient.post("/plans/waitlist", { plan, interval });
}
