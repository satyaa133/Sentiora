/** One-time "your password was changed" note for the sign-in page, per tab. */
const KEY = "sentiora_password_changed";

export function markPasswordChanged(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // The note is a courtesy: the password is changed either way.
  }
}

export function wasPasswordChanged(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function clearPasswordChanged(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
