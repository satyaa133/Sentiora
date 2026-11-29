import type { ReactNode } from "react";

import { Card, IconCheck, cx } from "@shared/ui";

import { PLANS, rupees, yearlySaving, type BillingInterval, type Plan } from "../../content/plans";

function Price({ plan, interval }: { plan: Plan; interval: BillingInterval }) {
  if (!plan.price) {
    return (
      <>
        <p className="mt-3 text-fg">
          <span className="font-display text-[36px] font-bold">₹0</span>
        </p>
        {/* Keeps the rows below level with the other plans. */}
        <p className="min-h-[24px]" aria-hidden="true" />
      </>
    );
  }
  return (
    <>
      <p className="mt-3 text-fg">
        <span className="font-display text-[36px] font-bold">{rupees(plan.price[interval])}</span>{" "}
        <span className="text-[15px] text-muted">/ {interval === "monthly" ? "month" : "year"}</span>
      </p>
      <p className="min-h-[24px] text-[15px] text-muted">
        {interval === "yearly" ? `Saves ${rupees(yearlySaving(plan.price))} a year` : null}
      </p>
    </>
  );
}

/** The four plans; `action` draws each card's button. */
export default function PlanCards({
  interval,
  action,
  heading: Heading = "h2",
}: {
  interval: BillingInterval;
  action?: (plan: Plan) => ReactNode;
  heading?: "h2" | "h3";
}) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {PLANS.map((plan) => (
        <Card as="li" key={plan.id} className="flex flex-col">
          <Heading className="text-[20px] font-semibold text-fg">{plan.name}</Heading>
          <p className="mt-1 min-h-[46px] text-[15px] text-muted">{plan.who}</p>
          <Price plan={plan} interval={interval} />
          <ul className={cx("mt-4 space-y-2 text-[16px] text-fg", action ? "mb-6" : undefined)}>
            {[
              ["AI answers", plan.aiAnswers],
              ["AI summaries", plan.aiSummaries],
              ["Saves", plan.saves],
            ].map(([label, value]) => (
              <li key={label} className="flex items-start gap-2">
                <IconCheck size={18} className="mt-1 shrink-0 text-accent-soft-fg" />
                <span>
                  {label}: <strong className="font-semibold">{value}</strong>
                </span>
              </li>
            ))}
          </ul>
          {action ? <div className="mt-auto">{action(plan)}</div> : null}
        </Card>
      ))}
    </ul>
  );
}
