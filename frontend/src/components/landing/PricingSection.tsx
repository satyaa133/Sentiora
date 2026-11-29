import { Link } from "react-router-dom";

import { buttonClasses } from "@shared/ui";

import PlanCards from "../public/PlanCards";

/** Monthly beta prices; the full page has yearly prices and the waitlist (W5). */
export default function PricingSection() {
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-16 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id="pricing-heading" className="font-display text-section text-fg">
          Start free.
        </h2>
        <p className="mt-4 max-w-2xl text-[18px] leading-relaxed text-muted">
          Beta prices, which may change before billing starts. Nothing is charged today.
        </p>
        <div className="mt-8">
          <PlanCards interval="monthly" heading="h3" />
        </div>
        <Link to="/pricing" className={`${buttonClasses("secondary", "lg")} mt-8`}>
          Compare plans
        </Link>
      </div>
    </section>
  );
}
