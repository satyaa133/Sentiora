/** Same rules as the API's StrongPassword (backend/app/schemas/auth.py). */
export const MIN_PASSWORD_LENGTH = 10;
/** bcrypt reads only the first 72 bytes. */
export const MAX_PASSWORD_BYTES = 72;

/** Why a new password isn't accepted, or null when it is. */
export function newPasswordIssue(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return "Password must be at least 10 characters.";
  }
  if (!/[A-Z]/.test(password)) return "Password must contain at least one uppercase letter.";
  if (!/[0-9]/.test(password)) return "Password must contain at least one number.";
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return "Password must be at most 72 characters.";
  }
  return null;
}
