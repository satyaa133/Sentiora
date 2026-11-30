/**
 * Public company and legal pages (REBUILD_PLAN W4). Drafts until a lawyer has
 * reviewed them (company.json `legalReviewedOn`).
 *
 * Rule for editing: write only what the code does today. Inline markup is
 * limited to {{companyField}} and [label](/path or mailto:).
 */

import { companyValue } from "../company";

export type Block = string | { list: string[] } | { table: { head: string[]; rows: string[][] } };

export interface Section {
  id: string;
  heading: string;
  blocks: Block[];
}

export interface PublicPage {
  path: string;
  title: string;
  intro: string;
  /** Legal pages show the draft banner and a date. */
  legal: boolean;
  updated?: string;
  sections: Section[];
}

const UPDATED = "2026-11-29";

const PRIVACY: PublicPage = {
  path: "/privacy-policy",
  title: "Privacy policy",
  intro:
    "Sentiora saves the pages, videos and files you choose, so you can search them and ask questions. This policy says what we keep, why, who helps us process it, and what you can do about it.",
  legal: true,
  updated: UPDATED,
  sections: [
    {
      id: "who",
      heading: "Who we are",
      blocks: [
        "Sentiora is run by {{legalName}}, {{address}}. For privacy questions write to {{privacyEmail}}.",
      ],
    },
    {
      id: "collect",
      heading: "What we collect",
      blocks: [
        {
          table: {
            head: ["Data", "Why we have it"],
            rows: [
              ["Email, name and a scrambled (hashed) password", "To create and secure your account"],
              ["Time zone and the settings you choose", "To run the app the way you set it"],
              [
                "Pages, video transcripts, PDFs, files and notes you save: their text, title, link, author and basic page details",
                "To give you search and answers. Saving happens only when you choose it",
              ],
              ["Summaries, key points and likely questions made from your saves", "To answer faster"],
              [
                "IP address and browser details when you sign in, and IP addresses in server logs",
                "Security: to limit password guessing and abuse",
              ],
              [
                "Ratings and comments you give on answers, with a fingerprint of the question rather than its text",
                "To improve answers",
              ],
              [
                "How often AI features are used: time, size, cost and whether it worked, not the text",
                "To control cost and fix problems",
              ],
              ["The privacy notice version you accepted, and when", "To keep a record of your consent"],
              ["The paid plan you chose on the waitlist, if you joined it", "To tell you when plans start"],
            ],
          },
        },
        "We don't sell your data, show ads, or use advertising or analytics trackers.",
      ],
    },
    {
      id: "extension",
      heading: "The Chrome extension",
      blocks: [
        "The extension reads a page only when you open its window to check or save that page. Opening the window checks the page's address and whether it looks sensitive, in your browser. The page's content is sent to us only when you click Save now.",
        "It refuses banking, payment, health, insurance, tax, government-ID and sign-in pages it recognises, pages with a visible password box, pages marked noindex, and any site you block. On GitHub it saves only pages GitHub marks as belonging to a public repository. It saves AI chats (ChatGPT, Claude, Gemini) only if you turn that on in Sources, and then only the conversation you have open. It can't recognise every sensitive page, so check before you save.",
        "It asks for access to all sites because you can save from any site. It also works on local PDF files if you turn that on in Chrome.",
        "Sentiora's use of information received from Chrome APIs follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including its Limited Use requirements.",
      ],
    },
    {
      id: "ai",
      heading: "AI providers",
      blocks: [
        "Search and instant answers run on our own servers and send nothing to AI providers.",
        "When you choose Explain with AI, we send your question, recent questions and answers from that conversation, and the relevant parts of your saves. To write a summary, we send that save's title and text, up to about 12,000 characters. Summaries are requested when you use Save now, choose Summarise, open a save, or a save is used in an answer.",
        "AI features need your agreement to our privacy notice. Current AI providers: {{aiProviders}}. See [who processes data for us](/subprocessors).",
      ],
    },
    {
      id: "share",
      heading: "Who else sees your data",
      blocks: [
        "Other users can't see your saves or answers. We share data only with the companies that help us run Sentiora, listed on [this page](/subprocessors), and when the law requires it.",
        "Some of these companies may process data outside India.",
      ],
    },
    {
      id: "keep",
      heading: "How long we keep it",
      blocks: [
        {
          list: [
            "Your account and saves: until you delete them or your account.",
            "A save you delete: its text, title, address, summary and search pieces are erased from our database at once. An empty record with the date stays until you delete your account.",
            "Cached answers: up to 24 hours. Email confirmation codes: 10 minutes, stored scrambled.",
            "Password reset links: 30 minutes; a used or expired link's record stays until you ask for another or delete your account.",
            "Sign-in records, ratings, waitlist choice and AI usage records: until you delete your account.",
            "Server logs and backups: {{logAndBackupRetention}}.",
          ],
        },
      ],
    },
    {
      id: "rights",
      heading: "Your choices and rights",
      blocks: [
        {
          list: [
            "See, rename or delete any save in the app.",
            "Download your saves as a JSON file from Privacy in the app.",
            "Change your name, time zone and password in Settings.",
            "Delete your account in Settings. This erases your account and everything in it from our database at once. Copies in backups go when those backups expire.",
            "Not agree to AI processing: search and instant answers still work, though creating an account needs the notice accepted.",
            "Ask us to correct or erase data, ask what we hold, or name someone to act for you, under India's Digital Personal Data Protection Act, 2023.",
          ],
        },
        "To use a right you can't exercise in the app, write to {{privacyEmail}}.",
      ],
    },
    {
      id: "grievance",
      heading: "Complaints",
      blocks: [
        "Grievance officer: {{grievanceOfficer}}, {{grievanceEmail}}. If you aren't satisfied with our answer, you may complain to the Data Protection Board of India.",
      ],
    },
    {
      id: "children",
      heading: "Age",
      blocks: ["Sentiora is for people aged 18 and over. If you think a child has an account, tell us and we will remove it."],
    },
    {
      id: "changes",
      heading: "Changes",
      blocks: [
        "We will update the date above when this policy changes. If the AI privacy notice changes, you will be asked to accept the new one before using AI features.",
      ],
    },
  ],
};

const TERMS: PublicPage = {
  path: "/terms",
  title: "Terms of service",
  intro: "These are the rules for using Sentiora. By creating an account you agree to them.",
  legal: true,
  updated: UPDATED,
  sections: [
    {
      id: "account",
      heading: "Your account",
      blocks: [
        {
          list: [
            "You must be 18 or over.",
            "Give a real email address and keep your password to yourself.",
            "You are responsible for what happens in your account. Tell us quickly if someone else gets in.",
          ],
        },
      ],
    },
    {
      id: "content",
      heading: "Your content",
      blocks: [
        "What you save stays yours, or belongs to whoever made it. You let us store and process it only to run Sentiora for you.",
        "Save only what you are allowed to keep a personal copy of. You are responsible for copyright, privacy and any confidentiality duty that applies to it.",
      ],
    },
    {
      id: "use",
      heading: "What you may not do",
      blocks: [
        {
          list: [
            "Break the law or other people's rights.",
            "Save other people's private information without a right to it.",
            "Attack, overload, copy or resell the service, or get around its limits.",
            "Use it to build a competing AI model or to collect content in bulk.",
          ],
        },
      ],
    },
    {
      id: "ai",
      heading: "AI answers",
      blocks: [
        "Answers can be wrong or incomplete. Check the linked sources before relying on one, and don't treat answers as medical, legal or financial advice.",
      ],
    },
    {
      id: "plans",
      heading: "Plans and payment",
      blocks: [
        "Sentiora isn't charging anyone yet. Before any paid plan starts we will show its price, limits and taxes, and you will choose whether to buy. See [refunds](/refunds).",
      ],
    },
    {
      id: "service",
      heading: "The service",
      blocks: [
        "We work to keep Sentiora running but can't promise it will never stop, change or lose data. Keep your own copy of anything important; you can export your saves at any time.",
      ],
    },
    {
      id: "end",
      heading: "Ending your account",
      blocks: [
        "You can delete your account in Settings at any time. We may suspend an account that breaks these terms or puts others at risk, and will tell you why unless the law stops us.",
      ],
    },
    {
      id: "liability",
      heading: "Liability",
      blocks: ["{{liabilityClause}}"],
    },
    {
      id: "law",
      heading: "Law",
      blocks: ["Indian law applies. Courts in {{governingCity}} decide disputes, unless the law gives you another choice."],
    },
    {
      id: "contact",
      heading: "Contact",
      blocks: ["{{legalName}}, {{address}}. Write to {{supportEmail}}."],
    },
  ],
};

const REFUNDS: PublicPage = {
  path: "/refunds",
  title: "Cancellation and refunds",
  intro: "Sentiora isn't charging anyone yet, so there is nothing to refund today.",
  legal: true,
  updated: UPDATED,
  sections: [
    {
      id: "cancel",
      heading: "Cancelling",
      blocks: ["{{cancellationTerms}}"],
    },
    {
      id: "refund",
      heading: "Refunds",
      blocks: ["{{refundTerms}}"],
    },
    {
      id: "delivery",
      heading: "Delivery",
      blocks: ["Sentiora is an online service. Nothing is shipped."],
    },
    { id: "help", heading: "Help", blocks: ["Write to {{supportEmail}}."] },
  ],
};

const COOKIES: PublicPage = {
  path: "/cookies",
  title: "Cookies and browser storage",
  intro:
    "Sentiora sets no cookies of its own and uses no advertising or analytics trackers. It keeps a few things in your browser's storage so the app works.",
  legal: true,
  updated: UPDATED,
  sections: [
    {
      id: "web",
      heading: "The website",
      blocks: [
        {
          table: {
            head: ["What", "Why", "How long"],
            rows: [
              ["Sign-in tokens", "To keep you signed in", "Until you sign out, or they expire (30 days)"],
              ["Ask history", "Your past questions and answers, kept only in this browser", "Until you sign out"],
              ["Blocked sites", "Sites the extension must refuse", "Until you change it"],
              ["Theme and Echo settings", "Your display choices", "Until you change them"],
              ["Dismissed suggestions and one-time notices", "So they aren't shown again", "Until you close the tab"],
            ],
          },
        },
      ],
    },
    {
      id: "extension",
      heading: "The extension",
      blocks: [
        "The extension keeps its own sign-in tokens, your email, your blocked sites, and the addresses of pages saved in this browser session, so it can tell you a page is already saved.",
      ],
    },
    {
      id: "control",
      heading: "Your control",
      blocks: ["Clearing site data in your browser removes all of it and signs you out."],
    },
  ],
};

const SECURITY: PublicPage = {
  path: "/security",
  title: "Security",
  intro: "What people read is personal. This is how Sentiora protects it today.",
  legal: false,
  sections: [
    {
      id: "how",
      heading: "How we protect your data",
      blocks: [
        {
          list: [
            "Passwords are stored only as bcrypt hashes, never as text.",
            "Sign-in sessions use short-lived tokens. Refresh tokens are stored hashed and change each time they are used; reusing an old one ends every session.",
            "Sign-in attempts, password changes and AI requests are limited.",
            "Every request for a save, answer or cached result is tied to your account.",
            "The extension refuses sensitive sites it recognises in your browser, and the server refuses the same list of sites.",
            "Search and instant answers run on our own servers.",
            "Error reports leave out page text, questions, passwords and sign-in tokens.",
            "Automated tests check that one user can't reach another's data and that text inside a saved page can't take over AI answers.",
          ],
        },
        "No system is perfectly secure, and we hold no security certification today.",
      ],
    },
    {
      id: "report",
      heading: "Report a problem",
      blocks: [
        "Found a vulnerability? Write to {{securityEmail}} with what it allows and how to reproduce it. Please don't open a public issue, use other people's data, or disrupt the service. We aim to reply within 3 working days.",
      ],
    },
  ],
};

const SUBPROCESSORS: PublicPage = {
  path: "/subprocessors",
  title: "Who processes data for us",
  intro: "These companies help us run Sentiora. We'll update this page when the list changes.",
  legal: true,
  updated: UPDATED,
  sections: [
    {
      id: "list",
      heading: "The list",
      blocks: [
        {
          table: {
            head: ["Company", "What for", "What they receive"],
            rows: [
              ["{{hosting}}", "Servers, database and backups", "Everything Sentiora stores"],
              [
                "{{aiProviders}}",
                "Written AI answers and summaries",
                "Your question, recent conversation and relevant parts of your saves; a save's text for summaries",
              ],
              ["Resend", "Account emails: codes, welcome, password and account notices, waitlist", "Your email address and the email"],
              [
                "Sentry (only while error reports are switched on)",
                "Finding crashes in the website and extension",
                "The kind of error and where in our code it happened; no page text, addresses, questions or account details. Any web request also shows Sentry an IP address",
              ],
            ],
          },
        },
        "Search and instant answers use none of the AI providers.",
      ],
    },
  ],
};

const ABOUT: PublicPage = {
  path: "/about",
  title: "About Sentiora",
  intro:
    "You read something useful, then can't find it again. Sentiora is a private memory for what you read.",
  legal: false,
  sections: [
    {
      id: "what",
      heading: "What it does",
      blocks: [
        "Save an article, a PDF, a YouTube video's transcript or a note with one click. Later, search by meaning or ask a question. Sentiora answers from what you saved and links the source, or tells you it isn't there.",
      ],
    },
    {
      id: "believe",
      heading: "What we hold to",
      blocks: [
        {
          list: [
            "You choose what is saved. Nothing is saved on its own.",
            "Answers show where they came from.",
            "Search and instant answers never leave our servers; AI is a button you press.",
            "You can download your saves and delete your account yourself.",
          ],
        },
      ],
    },
    {
      id: "who",
      heading: "Who makes it",
      blocks: ["Sentiora is made by {{legalName}}. [Get in touch](/contact)."],
    },
  ],
};

/** The inbox every topic shares, or null when they differ or one is unknown. */
function sharedInbox(): string | null {
  const fields = ["supportEmail", "privacyEmail", "grievanceEmail", "securityEmail"] as const;
  const inboxes = new Set(fields.map(companyValue));
  const [only] = inboxes;
  return inboxes.size === 1 && only ? only : null;
}

const CONTACT_EMAIL: Block[] = sharedInbox()
  ? [
      "For anything, write to {{supportEmail}}:",
      {
        list: [
          "help with your account",
          "privacy questions and requests",
          "complaints, for our grievance officer, {{grievanceOfficer}}",
          "security problems (see [how to report one](/security))",
        ],
      },
    ]
  : [
      {
        table: {
          head: ["For", "Write to"],
          rows: [
            ["Help with your account", "{{supportEmail}}"],
            ["Privacy questions and requests", "{{privacyEmail}}"],
            ["Complaints (grievance officer: {{grievanceOfficer}})", "{{grievanceEmail}}"],
            ["Security problems", "{{securityEmail}}"],
          ],
        },
      },
    ];

const CONTACT: PublicPage = {
  path: "/contact",
  title: "Contact",
  intro: "Write to us and a person will read it.",
  legal: false,
  sections: [
    { id: "email", heading: "Email", blocks: CONTACT_EMAIL },
    { id: "post", heading: "Post", blocks: ["{{legalName}}, {{address}}"] },
  ],
};

export const PUBLIC_PAGES: PublicPage[] = [
  PRIVACY,
  TERMS,
  REFUNDS,
  COOKIES,
  SECURITY,
  SUBPROCESSORS,
  ABOUT,
  CONTACT,
];
