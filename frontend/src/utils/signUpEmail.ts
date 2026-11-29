import { signUpEmailIssue as issueFor } from "@shared/ui";

/** Reserved example.* domains count only in test builds (VITE_ALLOW_TEST_EMAIL_DOMAINS=true). */
export function signUpEmailIssue(email: string): string | null {
  return issueFor(email, {
    allowTestDomains: import.meta.env.VITE_ALLOW_TEST_EMAIL_DOMAINS === "true",
  });
}
