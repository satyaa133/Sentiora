import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { COMPANY_LABELS, companyValue, type CompanyField } from "../../content/company";

const TOKEN = /\{\{(\w+)\}\}|\[([^\]]+)\]\(([^)]+)\)/g;
const LINK = "text-link underline hover:no-underline";

function company(name: string, key: number): ReactNode {
  const field = name as CompanyField;
  const value = companyValue(field);
  if (value === null) {
    return (
      <mark key={key} className="rounded bg-accent-soft px-1 text-accent-soft-fg">
        [{COMPANY_LABELS[field] ?? name}: to be confirmed]
      </mark>
    );
  }
  return /^\S+@\S+$/.test(value) ? (
    <a key={key} href={`mailto:${value}`} className={LINK}>
      {value}
    </a>
  ) : (
    value
  );
}

/** Text with {{companyField}} and [label](href); nothing else is interpreted. */
export default function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    parts.push(text.slice(last, match.index));
    last = match.index + match[0].length;
    const [, field, label, href] = match;
    if (field) {
      parts.push(company(field, match.index));
    } else if (href?.startsWith("/")) {
      parts.push(
        <Link key={match.index} to={href} className={LINK}>
          {label}
        </Link>,
      );
    } else {
      parts.push(
        <a key={match.index} href={href} className={LINK} target="_blank" rel="noopener noreferrer">
          {label}
        </a>,
      );
    }
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}
