import { useState, type FormEvent } from "react";
import { Button, Card, newPasswordIssue } from "@shared/ui";
import PasswordField from "../PasswordField";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorCode, getApiErrorMessage } from "../../services/apiClient";

interface FieldErrors {
  current?: string;
  next?: string;
  confirm?: string;
  general?: string;
}

/** Change password (REBUILD_PLAN W2). The API ends every session, so the user signs in again. */
export function ChangePasswordSection() {
  const { changePassword } = useAuth();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!current) found.current = "Enter your current password.";
    const issue = newPasswordIssue(next);
    if (issue) found.next = issue;
    else if (next === current) found.next = "Choose a password different from your current one.";
    if (confirm !== next) found.confirm = "The passwords don't match.";
    return found;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      // Signs out, so ProtectedRoute opens Login, which shows the confirmation.
      await changePassword(current, next);
    } catch (err) {
      setErrors(
        getApiErrorCode(err) === "AUTH_INVALID_CREDENTIALS"
          ? { current: "That password is not right, so nothing was changed." }
          : { general: getApiErrorMessage(err, "Could not change your password. Try again.") },
      );
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setOpen(false);
    setCurrent("");
    setNext("");
    setConfirm("");
    setErrors({});
  }

  return (
    <Card as="section" aria-labelledby="settings-password-heading" padding="lg">
      <h2 id="settings-password-heading" className="text-[20px] font-semibold text-fg">
        Password
      </h2>
      <p className="mt-1 text-[15px] text-muted">
        Changing it signs you out here and, within 15 minutes, on every other device.
      </p>
      {open ? (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-4 max-w-md space-y-3"
          aria-label="Change password"
        >
          <PasswordField
            id="settings-current-password"
            label="Current password"
            autoComplete="current-password"
            autoFocus
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            error={errors.current}
          />
          <PasswordField
            id="settings-new-password"
            label="New password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            error={errors.next}
          />
          <PasswordField
            id="settings-confirm-password"
            label="Confirm new password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            error={errors.confirm}
          />
          {errors.general ? (
            <p role="alert" className="text-[15px] text-link">
              {errors.general}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={saving}>
              Change password
            </Button>
            <Button type="button" variant="secondary" onClick={cancel} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
          Change password
        </Button>
      )}
    </Card>
  );
}
