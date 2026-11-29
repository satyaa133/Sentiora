import apiClient from "./apiClient";

/** Confirm an email with the code sent to it. */
export async function verifyEmail(email: string, code: string): Promise<void> {
  await apiClient.post("/auth/verify-email", { email, code });
}

/** Ask for a new code. The answer is the same for every address. */
export async function resendVerification(email: string): Promise<void> {
  await apiClient.post("/auth/resend-verification", { email });
}
