/** Throwaway providers refused at sign-up; same list as the API's disposable_domains.py. */
const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "20minutemail.com",
  "anonbox.net",
  "burnermail.io",
  "byom.de",
  "discard.email",
  "discardmail.com",
  "dispostable.com",
  "dropmail.me",
  "emailfake.com",
  "emailondeck.com",
  "fakeinbox.com",
  "fakemail.net",
  "fakemailgenerator.com",
  "getairmail.com",
  "getnada.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "inboxbear.com",
  "inboxkitten.com",
  "incognitomail.org",
  "jetable.org",
  "mail-temp.com",
  "mail.tm",
  "mailcatch.com",
  "maildrop.cc",
  "mailinator.com",
  "mailinator.net",
  "mailnesia.com",
  "mailnull.com",
  "mailsac.com",
  "mailtemp.net",
  "mintemail.com",
  "minuteinbox.com",
  "moakt.com",
  "mohmal.com",
  "mytemp.email",
  "mytrashmail.com",
  "nada.email",
  "sharklasers.com",
  "smailpro.com",
  "spam4.me",
  "spambog.com",
  "spamgourmet.com",
  "temp-mail.io",
  "temp-mail.org",
  "tempail.com",
  "tempinbox.com",
  "tempmail.dev",
  "tempmail.net",
  "tempmail.plus",
  "tempmailo.com",
  "tempr.email",
  "throwawaymail.com",
  "tmail.ws",
  "tmpmail.net",
  "tmpmail.org",
  "trash-mail.com",
  "trashmail.com",
  "trashmail.de",
  "trashmail.net",
  "wegwerfmail.de",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
]);

/** Reserved example domains: accepted only when a test build opts in. */
const TEST_EMAIL_DOMAINS = new Set(["example.com", "example.dev"]);

export interface SignUpEmailOptions {
  /** Accept the reserved example domains (test and e2e builds only). */
  allowTestDomains?: boolean;
}

/** Why an address can't be used to sign up, or null when it can. */
export function signUpEmailIssue(email: string, options: SignUpEmailOptions = {}): string | null {
  const match = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(email.trim().toLowerCase());
  const domain = match?.[1];
  if (!domain) return "Please enter a valid email.";
  if (TEST_EMAIL_DOMAINS.has(domain) && !options.allowTestDomains) {
    return "Please use a valid email address.";
  }
  const parts = domain.split(".");
  const throwaway = parts.some((_, i) => DISPOSABLE_DOMAINS.has(parts.slice(i).join(".")));
  return throwaway ? "Please use a permanent email address." : null;
}
