/**
 * Outbound links for the landing page. Unknown destinations are left as TODO and
 * fall back to safe in-app targets until real URLs exist.
 */

// The Chrome Web Store listing, once it exists (S10). Until then the main button
// reads "Get started free" and opens sign-up.
export const CHROME_STORE_URL: string | null = null;
export const GET_STARTED_PATH = "/signup";

export interface FooterColumn {
  title: string;
  links: Array<{ label: string; href: string }>;
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "Pricing", href: "/pricing" },
      { label: "Privacy", href: "/#privacy" },
      { label: "Questions", href: "/#faq" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Security", href: "/security" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy policy", href: "/privacy-policy" },
      { label: "Terms", href: "/terms" },
      { label: "Refunds", href: "/refunds" },
      { label: "Cookies", href: "/cookies" },
      { label: "Data processors", href: "/subprocessors" },
    ],
  },
];

// A real 10-15s screen recording of the extension (DESIGN.md §9.4). While null,
// the landing page shows the animated stand-in.
export const EXTENSION_CLIP_VIDEO: { src: string; poster: string } | null = null;
