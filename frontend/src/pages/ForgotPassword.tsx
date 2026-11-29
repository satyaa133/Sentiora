import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { Button, TextField, buttonClasses } from "@shared/ui";
import AuthLayout from "../components/AuthLayout";
import { getApiErrorMessage } from "../services/apiClient";
import { requestPasswordReset } from "../services/passwordService";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Please enter a valid email.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await requestPasswordReset(address);
      setSent(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not send the link. Please try again."));
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthLayout
      title={sent ? "Check your email" : "Reset your password"}
      subtitle={sent ? undefined : "Enter your email and we'll send you a link."}
      echo={sent ? "happy" : "idle"}
      footer={
        <>
          Remember your password?{" "}
          <Link to="/login" className="font-semibold text-link hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <div className="space-y-5">
          <p role="status" className="rounded-btn bg-raised px-4 py-3 text-[15px] text-fg">
            If that address has a Sentiora account, a reset link is on its way. It works once,
            for 30 minutes. Check your spam folder if you don&apos;t see it.
          </p>
          <Link to="/login" className={buttonClasses("primary", "lg", true)}>
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            id="forgot-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={error ?? undefined}
          />
          <Button type="submit" size="lg" fullWidth loading={sending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
