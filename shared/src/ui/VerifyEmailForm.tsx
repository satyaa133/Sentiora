import { useEffect, useState, type FormEvent } from "react";

import { Button } from "./Button.js";
import { TextField } from "./Field.js";

const RESEND_WAIT_SECONDS = 60;

export interface VerifyEmailFormProps {
  email: string;
  /** Checks the code and signs in; its error is shown as `describeError` says. */
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  describeError: (error: unknown) => string;
  onBack: () => void;
}

/** The 6-digit code step of sign-up, for the website and the extension (W8). */
export function VerifyEmailForm({
  email,
  onVerify,
  onResend,
  describeError,
  onBack,
}: VerifyEmailFormProps) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_WAIT_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6 digits from the email.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await onVerify(code);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    setWait(RESEND_WAIT_SECONDS);
    try {
      await onResend();
      setNotice("A new code is on its way. The earlier one no longer works.");
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Confirm your email" className="space-y-4">
      <p className="text-[16px] text-muted">
        We sent a 6-digit code to <strong className="break-all text-fg">{email}</strong>. It works
        for 10 minutes. Check your spam folder if you don&apos;t see it.
      </p>
      <TextField
        id="verify-code"
        label="Code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
        error={error ?? undefined}
      />
      <Button type="submit" size="lg" fullWidth loading={busy}>
        Confirm email
      </Button>
      <p role="status" className="min-h-[24px] text-[15px] text-muted">
        {notice}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={wait > 0}
          onClick={() => void handleResend()}
        >
          {wait > 0 ? `New code in ${wait}s` : "Send a new code"}
        </Button>
      </div>
    </form>
  );
}
