import { useEffect } from "react";
import { IconAlert } from "@shared/ui";

import PublicFooter from "../components/public/PublicFooter";
import PublicHeader from "../components/public/PublicHeader";
import RichText from "../components/public/RichText";
import { legalReviewed } from "../content/company";
import { PUBLIC_PAGES, type Block } from "../content/legal/pages";
import NotFound from "./NotFound";

function BlockView({ block }: { block: Block }) {
  if (typeof block === "string") {
    return (
      <p className="mt-3 text-[17px] leading-relaxed text-fg">
        <RichText text={block} />
      </p>
    );
  }
  if ("list" in block) {
    return (
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[17px] leading-relaxed text-fg">
        {block.list.map((item) => (
          <li key={item}>
            <RichText text={item} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    // Focusable so a keyboard user can scroll a wide table on a phone.
    <div
      className="mt-4 overflow-x-auto rounded-card border border-line"
      role="region"
      aria-label="Table"
      tabIndex={0}
    >
      <table className="w-full min-w-[480px] text-left text-[16px]">
        <thead className="bg-raised">
          <tr>
            {block.table.head.map((cell) => (
              <th key={cell} scope="col" className="px-4 py-3 font-semibold text-fg">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {block.table.rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell, index) => (
                <td key={index} className="px-4 py-3 align-top leading-relaxed text-fg">
                  <RichText text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One of the company and legal pages (REBUILD_PLAN W4). */
export default function PublicInfoPage({ path }: { path: string }) {
  const page = PUBLIC_PAGES.find((candidate) => candidate.path === path);

  useEffect(() => {
    if (!page) return;
    const before = document.title;
    document.title = `${page.title} · Sentiora`;
    window.scrollTo(0, 0);
    return () => {
      document.title = before;
    };
  }, [page]);

  if (!page) return <NotFound />;
  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <PublicHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        {page.legal && !legalReviewed() ? (
          <p
            role="note"
            className="mb-8 flex items-start gap-2 rounded-btn bg-accent-soft px-4 py-3 text-[15px] text-accent-soft-fg"
          >
            <IconAlert size={18} className="mt-0.5 shrink-0" />
            Draft, not yet in force. It is waiting for details and a legal review.
          </p>
        ) : null}
        <h1 className="font-display text-section text-fg">{page.title}</h1>
        {page.updated ? (
          <p className="mt-3 text-[15px] text-muted">
            Last updated <time dateTime={page.updated}>{page.updated}</time>
          </p>
        ) : null}
        <p className="mt-5 text-[18px] leading-relaxed text-muted">
          <RichText text={page.intro} />
        </p>
        {page.sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-heading`} className="mt-10 scroll-mt-16">
            <h2 id={`${section.id}-heading`} className="text-[24px] font-semibold text-fg">
              {section.heading}
            </h2>
            {section.blocks.map((block, index) => (
              <BlockView key={index} block={block} />
            ))}
          </section>
        ))}
      </main>
      <PublicFooter />
    </div>
  );
}
