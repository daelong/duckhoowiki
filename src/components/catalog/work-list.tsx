import Link from "next/link";
import type { ReactNode } from "react";
import { workTypeLabels, type WorkSummary } from "../../lib/work-catalog";

export function WorkList({ works }: { works: WorkSummary[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="공개 작품">
      {works.map((work) => (
        <li key={work.slug} className="min-w-0">
          <Link
            href={`/works/${work.slug}`}
            aria-labelledby={`work-${work.slug}`}
            className="group flex h-full min-h-36 flex-col rounded-xl border border-rule bg-surface px-5 py-5 shadow-[0_3px_12px_#251b3808] hover:border-accent"
          >
            <span className="mb-2.5 self-start rounded-sm bg-canvas px-2 py-1 text-xs font-semibold text-accent">
              {workTypeLabels[work.type]}
            </span>
            <h3 id={`work-${work.slug}`} className="text-xl font-bold tracking-tight [overflow-wrap:anywhere] group-hover:underline">
              {work.title}
            </h3>
            {work.safe_aliases.length > 0 && (
              <p className="mt-1 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{work.safe_aliases.join(", ")}</p>
            )}
            {work.creator_credit && (
              <p className="mt-3 text-sm text-muted [overflow-wrap:anywhere]">{work.creator_credit}</p>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CatalogNotice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-rule bg-surface p-5 sm:p-6">
      <h3 className="font-semibold">{title}</h3>
      {children && <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted">{children}</div>}
    </div>
  );
}
