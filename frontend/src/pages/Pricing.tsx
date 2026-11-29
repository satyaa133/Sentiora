import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button, IconCheck, buttonClasses, cx } from "@shared/ui";

import PlanCards from "../components/public/PlanCards";
import PublicFooter from "../components/public/PublicFooter";
import PublicHeader from "../components/public/PublicHeader";
import { IN_EVERY_PLAN, type BillingInterval, type Plan } from "../content/plans";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/apiClient";
import { joinWaitlist } from "../services/planService";

const INTERVALS: Array<{ id: BillingInterval; label: string }> = [
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
];

/** Plans and beta prices; paid plans take a waitlist until billing starts (W5, D19). */
export default function Pricing() {
  const { isAuthenticated } = useAuth();
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [joining, setJoining] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ plan: string; interval: BillingInterval } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const before = document.title;
    document.title = "Pricing · Sentiora";
    window.scrollTo(0, 0);
    return () => {
      document.title = before;
    };
  }, []);

  async function join(plan: Plan) {
    if (plan.id === "free") return;
    setJoining(plan.id);
    setMessage(null);
    try {
      await joinWaitlist(plan.id, interval);
      setJoined({ plan: plan.id, interval });
      setMessage({
        ok: true,
        text: `You're on the ${plan.name} (${interval}) waitlist. Nothing is charged.`,
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: getApiErrorMessage(err, "Could not join the waitlist. Please try again."),
      });
    } finally {
      setJoining(null);
    }
  }

  function action(plan: Plan) {
    if (plan.id === "free") {
      return (
        <Link
          to={isAuthenticated ? "/dashboard" : "/signup"}
          className={buttonClasses("primary", "md", true)}
        >
          {isAuthenticated ? "Open Sentiora" : "Start free"}
        </Link>
      );
    }
    if (!isAuthenticated) {
      return (
        <Link
          to="/signup"
          aria-label={`Sign up to join the ${plan.name} waitlist`}
          className={buttonClasses("secondary", "md", true)}
        >
          Sign up to join
        </Link>
      );
    }
    const onList = joined?.plan === plan.id && joined.interval === interval;
    return (
      <Button
        variant="secondary"
        fullWidth
        loading={joining === plan.id}
        disabled={onList || joining !== null}
        onClick={() => void join(plan)}
        aria-label={onList ? `On the ${plan.name} waitlist` : `Join the ${plan.name} waitlist`}
      >
        {onList ? "On the waitlist" : "Join the waitlist"}
      </Button>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <PublicHeader signedIn={isAuthenticated} />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="font-display text-section text-fg">Start free. Pay when you need more.</h1>
        <p className="mt-4 max-w-2xl text-[18px] leading-relaxed text-muted">
          Search and instant answers are free without limits. Paid plans give you more AI answers,
          summaries and saves.
        </p>
        <p className="mt-4 max-w-2xl rounded-btn bg-raised px-4 py-3 text-[15px] text-fg">
          These are beta prices and may change before billing starts. Nothing is charged today, and
          the limits below start when paid plans do. Taxes may be added.
        </p>

        <div role="radiogroup" aria-label="Billing" className="mt-8 inline-flex rounded-full bg-raised p-1">
          {INTERVALS.map((option) => (
            <label
              key={option.id}
              className={cx(
                "inline-flex min-h-touch cursor-pointer items-center rounded-full px-5 text-[15px] font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                interval === option.id ? "bg-surface text-fg" : "text-muted",
              )}
            >
              <input
                type="radio"
                name="billing"
                value={option.id}
                checked={interval === option.id}
                onChange={() => setInterval(option.id)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>

        <div className="mt-6">
          <PlanCards interval={interval} action={action} />
        </div>
        <p
          role={message && !message.ok ? "alert" : "status"}
          className={cx("mt-4 min-h-[24px] text-[16px]", message && !message.ok ? "text-link" : "text-fg")}
        >
          {message?.text}
        </p>
        {!isAuthenticated ? (
          <p className="text-[15px] text-muted">
            The waitlist needs a free account, so we know how to reach you. Come back to this page
            after signing up.
          </p>
        ) : null}

        <section aria-labelledby="every-plan-heading" className="mt-12">
          <h2 id="every-plan-heading" className="text-[24px] font-semibold text-fg">
            In every plan
          </h2>
          <ul className="mt-4 space-y-2 text-[17px] text-fg">
            {IN_EVERY_PLAN.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <IconCheck size={20} className="mt-1 shrink-0 text-accent-soft-fg" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-6 max-w-2xl text-[15px] leading-relaxed text-muted">
            Reaching a limit never deletes anything: you can still search, get instant answers,
            export and delete. Normal protection against abuse applies to every plan. See{" "}
            <Link to="/refunds" className="text-link underline">
              cancellation and refunds
            </Link>
            .
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
