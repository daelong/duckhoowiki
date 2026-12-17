import type { ReactNode } from "react";
import type { WorldQuery } from "@/lib/world-contract";
import { supportsTowerExplorer } from "@/lib/world-structure";
import { getReadingOptions } from "@/server/reading-scope";
import { supportsRelationshipGraph } from "@/server/relationship-graph";
import { ReadingControls } from "./reading-controls";

const sections = {
  recap: "복귀 요약", world: "세계관 구조", encyclopedia: "인물·조직·설정 백과",
  relationships: "관계도", timeline: "사건 타임라인", worldlines: "세계선 탐색",
};

export function overviewHref({ work, continuity, upTo, line }: WorldQuery) {
  const scope = new URLSearchParams({ continuity, upTo: String(upTo), ...(line && { line }) });
  return `/works/${work}?${scope}`;
}

type Props = {
  query: WorldQuery;
  section?: keyof typeof sections;
  keep?: Record<string, string>;
  children?: ReactNode;
};

export async function ReadingPanel({ query, section, keep = {}, children }: Props) {
  const showGraph = supportsRelationshipGraph(query.work, query.continuity);
  const editions = (await getReadingOptions(query.work)).filter((edition) =>
    section !== "relationships" || supportsRelationshipGraph(query.work, edition.slug),
  );
  const base = `/works/${query.work}`;
  const path = section ? `${base}/${section}` : base;
  const scope = new URLSearchParams({ continuity: query.continuity, upTo: String(query.upTo) });
  if (query.line) scope.set("line", query.line);
  const tab = "inline-flex min-h-11 items-center border-b-2 border-transparent px-2 text-sm font-semibold text-muted hover:text-accent aria-[current=page]:border-accent aria-[current=page]:text-accent";
  if (!editions.some((item) => item.slug === query.continuity)) {
    return <p role="status" className="my-5 text-muted">선택할 수 있는 설정 기준이 없습니다.</p>;
  }
  return (
    <ReadingControls key={`${path}?${scope}`} query={query} editions={editions} path={path} keep={keep}>
      <nav aria-label="세계관 탐색" className="mb-5 mt-2 flex flex-wrap gap-x-1 border-b border-rule">
        {Object.entries(sections).map(([page, label]) => page === "relationships" && !showGraph ? null : (
          <a key={page} className={tab} aria-current={page === section ? "page" : undefined}
            href={`${base}/${page}?${scope}`}>{label}</a>
        ))}
        {!section && supportsTowerExplorer(query.work, query.continuity) && (
          <a className={tab} href={`${base}/world?${scope}&view=floors`}>Tower Explorer</a>
        )}
      </nav>
      {children}
    </ReadingControls>
  );
}
