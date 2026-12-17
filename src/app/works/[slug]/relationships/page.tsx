import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseGraphQuery, relationLabels } from "@/lib/relationship-graph";
import { getRelationshipGraph } from "@/server/relationship-graph";
import { ReadingPanel, overviewHref } from "../reading-panel";
import { RelationshipExplorer } from "./relationship-explorer";

const title = "관계도";
export const metadata: Metadata = { title, robots: { index: false, follow: false } };

const field = "min-h-11 min-w-0 rounded-lg border border-rule bg-surface px-3 text-ink";
const button = "min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b]";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RelationshipsPage({ params, searchParams }: PageProps) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(rawSearch)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(key, entry));
    else if (value !== undefined) search.append(key, value);
  }
  const query = parseGraphQuery(slug, search);
  if (!query) notFound();
  const result = await getRelationshipGraph(query);
  if (result.kind !== "ok") notFound();

  const { work, scope, demo, focus, choices, moreChoices, types } = result.data;
  const path = `/works/${work.slug}/relationships`;
  const currentScope = new URLSearchParams({ continuity: scope.continuity, upTo: String(scope.upTo) });
  if (query.world.line) currentScope.set("line", query.world.line);
  const scopeFields = [...currentScope].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
  const filterScope = new URLSearchParams(currentScope);
  if (focus) filterScope.set("focus", focus);
  if (query.q) filterScope.set("q", query.q);
  const continuityLabel = scope.continuity === "original" ? "원작 설정 기준" : scope.continuity === "anime" ? "애니메이션 설정 기준" : null;

  return (
    <main className="catalog-container py-8 sm:py-12">
      <nav aria-label="현재 위치" className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <a href={overviewHref(query.world)} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">{work.title}</a>
        <span aria-hidden="true">/</span><span aria-current="page" className="text-muted">{title}</span>
      </nav>
      <header className="border-b border-rule pb-5">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        {demo && scope.continuity !== "original-kr" && <p className="mt-2 text-sm font-semibold text-accent">가상 테스트 자료로 구성한 관계도입니다.</p>}
      </header>

      <ReadingPanel query={query.world} section="relationships">
        {continuityLabel && <p className="mb-4 text-sm text-muted">{continuityLabel} · {scope.upTo === "all" ? "전체 공개" : `${scope.upTo}회차`}</p>}
        {query.world.line && <p className="mb-4 text-sm font-semibold text-accent">세계선 · {scope.line}</p>}
        <section aria-labelledby="graph-explore" className="grid gap-4">
          <h2 id="graph-explore" className="text-xl font-bold">직접 연결 탐색</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <form action={path} method="get" className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              {scopeFields}
              <label className="grid min-w-0 gap-1 text-sm font-semibold">이름으로 찾기
                <input className={field} type="search" name="q" maxLength={80} defaultValue={query.q} />
              </label>
              <button className={button} type="submit">검색</button>
            </form>
            {choices.length > 0 && (
              <form action={path} method="get" className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                {scopeFields}
                {query.q && <input type="hidden" name="q" value={query.q} />}
                <label className="grid min-w-0 gap-1 text-sm font-semibold">중심 항목
                  <select name="focus" defaultValue={focus ?? undefined} className={field}>
                    {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
                <button className={button} type="submit">이동</button>
              </form>
            )}
          </div>
          {moreChoices && <p className="text-sm text-muted">중심 항목은 최대 50개까지 표시됩니다. 이름으로 검색할 수 있습니다.</p>}
          {query.q && <a href={`${path}?${currentScope}`} className="w-fit font-semibold text-accent underline">검색 초기화</a>}
          {(types.length > 0 || query.type) && (
            <nav aria-label="관계 필터" className="flex flex-wrap gap-2">
              {[undefined, ...types].map((type) => {
                const filter = new URLSearchParams(filterScope);
                if (type) filter.set("type", type);
                return (
                  <a key={type ?? "all"} href={`${path}?${filter}`} aria-current={type === query.type ? "true" : undefined}
                    className="inline-flex min-h-11 items-center rounded-full border border-rule bg-surface px-4 text-sm font-semibold text-accent hover:bg-canvas aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-white">
                    {type ? relationLabels[type] : "모든 관계"}
                  </a>
                );
              })}
            </nav>
          )}
          <RelationshipExplorer key={`${currentScope}:${focus}:${query.type}:${query.q}`} data={result.data} focusPath={`${path}?${currentScope}`} />
        </section>
      </ReadingPanel>
    </main>
  );
}
