import { Link } from "react-router-dom";

import { Logo, ThemeToggle, buttonClasses } from "@shared/ui";

/** Header of the public pages other than the landing page. */
export default function PublicHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-btn focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" aria-label="Sentiora home" className="touch-target inline-flex shrink-0 rounded-btn">
            <Logo size={21} />
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle variant="icon" />
            {signedIn ? (
              <Link to="/dashboard" className={buttonClasses("primary", "md")}>
                Open Sentiora
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center rounded-btn px-3 text-[15px] text-fg hover:bg-raised"
                >
                  Log in
                </Link>
                <Link to="/signup" className={buttonClasses("primary", "md")}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
