import apiClient from "./apiClient";

/** Ask for a reset link. The answer is the same whether or not the account exists. */
export async function requestPasswordReset(email: string): Promise<void> {
  await apiClient.post("/auth/forgot-password", { email });
}

/** Set a new password with the token from the emailed link; ends every session. */
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiClient.post("/auth/reset-password", {
    reset_token: token,
    new_password: newPassword,
  });
}
