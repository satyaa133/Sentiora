import { Link } from "react-router-dom";

import { Logo } from "@shared/ui";

import { FOOTER_COLUMNS } from "../landing/links";

/** Footer of every public page. */
export default function PublicFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-10 sm:grid-cols-4 sm:px-6">
        <div className="col-span-2 sm:col-span-1">
          <Logo size={18} />
          <p className="mt-2 text-[15px] text-muted">A private memory for what you read.</p>
        </div>
        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-[15px] font-semibold text-fg">{column.title}</p>
            <ul className="mt-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link
                    to={link.href}
                    className="inline-flex min-h-touch items-center text-[15px] text-muted hover:text-fg hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
