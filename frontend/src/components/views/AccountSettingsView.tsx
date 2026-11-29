import { useMemo, useState, type FormEvent } from "react";
import { Button, Card, Label, TextField, ThemeToggle } from "@shared/ui";
import { useAuth } from "../../context/AuthContext";
import { getApiErrorMessage } from "../../services/apiClient";
import { deviceTimeZone, timeZoneOptions } from "../../utils/timezones";
import { ChangePasswordSection } from "./ChangePasswordSection";
import { DeleteAccountSection } from "./DeleteAccountSection";

const SELECT_CLASSES =
  "h-11 w-full rounded-btn border border-line bg-surface px-3 text-[16px] text-fg focus:border-accent focus:outline-none";

export default function AccountSettingsView() {
  const { user, updateProfile } = useAuth();
  const savedName = user?.profile?.display_name || user?.email?.split("@")[0] || "User";
  // "UTC" is the account default, so it means no zone was chosen yet.
  const savedZone = user?.profile?.timezone;
  const [displayName, setDisplayName] = useState(savedName);
  const [timezone, setTimezone] = useState(
    savedZone && savedZone !== "UTC" ? savedZone : deviceTimeZone(),
  );
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const zones = useMemo(() => timeZoneOptions(timezone, deviceTimeZone()), [timezone]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setStatus(null);
    const name = displayName.trim();
    if (!name || name.length > 80) {
      setNameError("Enter a name of 1 to 80 characters.");
      return;
    }
    setNameError(undefined);
    setSaving(true);
    try {
      await updateProfile({ display_name: name, timezone });
      setDisplayName(name);
      setStatus({ ok: true, text: "Saved." });
    } catch (err) {
      setStatus({
        ok: false,
        text: getApiErrorMessage(err, "Could not save your changes. Try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  const initialLetter = (savedName[0] || "U").toUpperCase();

  return (
    <div className="space-y-6">
      <Card as="section" aria-labelledby="settings-profile-heading" padding="lg">
        <div className="flex items-center gap-4 border-b border-line-soft pb-6">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-raised font-display text-2xl font-bold text-fg"
          >
            {initialLetter}
          </span>
          <div className="min-w-0">
            <h2
              id="settings-profile-heading"
              className="truncate text-[22px] font-semibold text-fg"
            >
              {savedName}
            </h2>
            <p className="truncate text-[15px] text-muted">{user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleSave} noValidate aria-label="Profile" className="mt-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Email"
              type="email"
              value={user?.email ?? ""}
              disabled
              readOnly
            />
            <TextField
              label="Display name"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              error={nameError}
            />
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="settings-timezone">Time zone</Label>
              <select
                id="settings-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                aria-describedby="settings-timezone-hint"
                className={SELECT_CLASSES}
              >
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <p id="settings-timezone-hint" className="text-[15px] text-muted">
                Saved to your account. Dates in the app still follow this device.
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button type="submit" loading={saving}>
              Save changes
            </Button>
            <p
              role={status && !status.ok ? "alert" : "status"}
              className={`text-[15px] ${status && !status.ok ? "text-link" : "text-muted"}`}
            >
              {status?.text}
            </p>
          </div>
        </form>
      </Card>

      <Card as="section" aria-labelledby="settings-appearance-heading" padding="lg">
        <h2
          id="settings-appearance-heading"
          className="text-[20px] font-semibold text-fg"
        >
          Appearance
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          System follows your device. Saved in this browser.
        </p>
        <ThemeToggle className="mt-4" />
      </Card>

      <ChangePasswordSection />
      <DeleteAccountSection />
    </div>
  );
}
