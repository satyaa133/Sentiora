import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, IconAlert, buttonClasses, newPasswordIssue } from "@shared/ui";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";
import { getApiErrorMessage } from "../services/apiClient";
import { resetPassword } from "../services/passwordService";
import { markPasswordChanged } from "../utils/passwordChangedNotice";

/** The token from "#token=…". Kept after "#" so no server ever receives it in a URL. */
function tokenFromLink(): string {
  return new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") ?? "";
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const [token] = useState(tokenFromLink);
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ next?: string; confirm?: string; general?: string }>({});

  // Take the token out of the address bar and history.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = newPasswordIssue(next);
    const found: typeof errors = {};
    if (issue) found.next = issue;
    if (confirm !== next) found.confirm = "The passwords don't match.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await resetPassword(token, next);
      markPasswordChanged();
      // The server ended every session, including this browser's.
      window.dispatchEvent(new Event("auth:logout"));
      navigate("/login", { replace: true });
    } catch (err) {
      setErrors({
        general: getApiErrorMessage(err, "Could not change your password. Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout
        title="Open the link again"
        subtitle="This page needs the link from your reset email."
        echo="faded"
      >
        <Link to="/forgot-password" className={buttonClasses("primary", "lg", true)}>
          Get a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="You'll be signed out everywhere and can sign in with it."
      footer={
        <Link to="/forgot-password" className="font-semibold text-link hover:underline">
          Get a new link
        </Link>
      }
    >
      {errors.general ? (
        <p
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-btn bg-accent-soft px-4 py-3 text-[15px] text-accent-soft-fg"
        >
          <IconAlert size={18} className="mt-0.5 shrink-0" />
          {errors.general}
        </p>
      ) : null}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <PasswordField
          id="reset-new-password"
          label="New password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          error={errors.next}
        />
        <PasswordField
          id="reset-confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={errors.confirm}
        />
        <Button type="submit" size="lg" fullWidth loading={saving}>
          Change password
        </Button>
      </form>
    </AuthLayout>
  );
}
