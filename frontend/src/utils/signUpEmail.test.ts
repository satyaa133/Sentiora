import { afterEach, describe, expect, it, vi } from "vitest";

import { signUpEmailIssue } from "./signUpEmail";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("signUpEmailIssue", () => {
  it("accepts personal, company, college and own domains", () => {
    for (const email of [
      "user@gmail.com",
      "ceo@acme-robotics.in",
      "me@my-own-domain.dev",
      "student@iitb.ac.in",
    ]) {
      expect(signUpEmailIssue(email), email).toBeNull();
    }
  });

  it("refuses throwaway providers and their subdomains, but not lookalikes", () => {
    for (const email of ["a@mailinator.com", "a@YOPMAIL.com", "a@x.guerrillamail.com"]) {
      expect(signUpEmailIssue(email), email).toBe("Please use a permanent email address.");
    }
    expect(signUpEmailIssue("a@notmailinator.com")).toBeNull();
  });

  it("refuses broken addresses", () => {
    for (const email of ["", "notanemail", "a@b", "a b@c.com"]) {
      expect(signUpEmailIssue(email), email).toBe("Please enter a valid email.");
    }
  });

  it("refuses reserved example domains unless a test build allows them", () => {
    vi.stubEnv("VITE_ALLOW_TEST_EMAIL_DOMAINS", "");
    expect(signUpEmailIssue("user@example.com")).not.toBeNull();
    vi.stubEnv("VITE_ALLOW_TEST_EMAIL_DOMAINS", "true");
    expect(signUpEmailIssue("user@example.com")).toBeNull();
  });
});
