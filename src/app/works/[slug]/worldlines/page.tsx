import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseWorldQuery } from "@/lib/world-contract";
import { transitionLabels } from "@/lib/worldlines";
import { getWorldlines } from "@/server/worldlines";
import { ReadingPanel, overviewHref } from "../reading-panel";
import { LineMap } from "./line-map";

const title = "세계선 탐색";
export const metadata: Metadata = { title, robots: { index: false, follow: false } };
const link = "inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4";
const tab = "inline-flex min-h-11 items-center rounded-lg border border-rule bg-surface px-4 text-sm font-semibold text-accent hover:bg-canvas aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-white";

export default async function WorldlinesPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(name, entry));
    else if (value !== undefined) search.append(name, value);
  }
  const query = parseWorldQuery(slug, search);
  if (!query) notFound();
  const result = await getWorldlines(query);
  if (result.kind !== "ok") notFound();

  const { work, scope, worldlines, transitions, sources, events, truncated } = result.data;
  const { continuity, upTo, line } = scope;
  const reviewed = continuity === "original-kr";
  const demo = work.safe_summary.startsWith("[로컬 테스트]") && !reviewed;
  const release = (seq: number) => reviewed ? `공개 순서 ${seq}` : `${seq}회차 공개`;
  const base = `/works/${slug}`;
  const path = `${base}/worldlines`;
  const range = { continuity, upTo: String(upTo) };
  const timeline = (lineSlug: string | null) => `${base}/timeline?${new URLSearchParams({ ...range, ...(lineSlug && { line: lineSlug }) })}`;
  const lines = worldlines.map((item) => ({
    id: item.id, label: item.safe_label, active: item.slug === line, release: release(item.reveal_seq),
    href: `${path}?${new URLSearchParams({ ...range, line: item.slug })}`,
  }));
  const byId = new Map(worldlines.map((item) => [item.id, item]));
  const connected = new Set(transitions.flatMap((edge) => [edge.from_line_id, edge.to_line_id]));
  const mappedLines = line ? lines.filter((item) => item.active || connected.has(item.id)) : lines;
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const sourcesById = new Map(sources.map((source) => [source.id, source]));

  function evidence(label: string, row: { id: string; source_id: string; reveal_seq: number }) {
    const source = sourcesById.get(row.source_id)!;
    return (
      <li key={row.id} className="py-2 text-sm leading-relaxed text-muted">
        <strong className="text-ink">{label}</strong> · {release(row.reveal_seq)}
        <div>{source.url ? <a href={source.url} rel="noreferrer" className={link}>{source.safe_label}</a> : source.safe_label} {source.locator}</div>
      </li>
    );
  }

  return (
    <main className="catalog-container py-8 [overflow-wrap:anywhere] sm:py-12">
      <nav aria-label="현재 위치" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted">
        <a className={link} href={overviewHref(query)}>{work.title}</a> / <span aria-current="page">{title}</span>
      </nav>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {(demo || reviewed) && <p className="mt-3 text-sm text-muted">{demo ? "가상 테스트 자료" : "한국어 원작 검수본"}</p>}
      <ReadingPanel query={query} section="worldlines">
        <div className="my-4 flex flex-wrap items-center justify-between gap-x-3">
          {lines.length > 1 ? (
            <nav aria-label="세계선 필터" className="flex flex-wrap gap-2">
              <a className={tab} aria-current={!line ? "page" : undefined} href={`${path}?${new URLSearchParams(range)}`}>모든 세계선</a>
              {lines.map((item) => (
                <a key={item.id} className={tab} aria-current={item.active ? "page" : undefined} href={item.href}>{item.label}</a>
              ))}
            </nav>
          ) : lines.length === 1 && <h2 className="text-xl font-bold">단일 세계선</h2>}
        </div>
        {truncated && <p role="status" className="mb-3 text-muted">표시 한도에 도달했습니다. 세계선을 선택해 연결 범위를 좁혀 보세요.</p>}
        {lines.length === 0 ? (
          <p role="status" className="py-6 text-muted">현재 범위에서 출처가 확인된 세계선이 없습니다.</p>
        ) : (
          <>
            {(mappedLines.length > 1 || transitions.length > 0) && <LineMap lines={mappedLines} transitions={transitions} />}
            {lines.length === 1 && (
              <div className="flex items-center gap-4 rounded-xl border border-rule bg-surface p-6">
                <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-4 border-accent" />
                <strong className="text-lg">{lines[0].label}</strong>
                <span aria-hidden="true" className="h-0.5 grow bg-accent" />
                <span className="text-sm text-muted">{lines[0].release}</span>
              </div>
            )}
            <details className="border-b border-rule">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent">세계선 출처</summary>
              <ul className="divide-y divide-rule">{worldlines.map((item) => evidence(item.safe_label, item))}</ul>
            </details>
            {transitions.length > 0 ? (
              <section aria-labelledby="transitions" className="mt-7">
                <h2 id="transitions" className="text-xl font-bold">{line ? "선택한 세계선의 전환" : "세계선 전환"}</h2>
                <p className="mt-1 text-sm break-keep text-muted">전환이 공개된 순서입니다. 관련 사건을 누르면 타임라인으로 이동합니다.</p>
                <ol className="mt-3 divide-y divide-rule">
                  {transitions.map((edge) => {
                    const from = byId.get(edge.from_line_id)!;
                    const to = byId.get(edge.to_line_id)!;
                    const event = eventsById.get(edge.event_id)!;
                    const eventLine = event.worldline_id ? byId.get(event.worldline_id)!.slug : line ?? from.slug;
                    return (
                      <li key={edge.id} id={`transition-${edge.id}`} className="scroll-mt-5 py-5 target:bg-surface target:ring-2 target:ring-accent">
                        <article className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
                          <p className="text-sm font-bold leading-7 text-accent">
                            {release(edge.reveal_seq)} · {transitionLabels[edge.transition_type]}
                            {edge.cyclic && <span className="ms-2 inline-block rounded-md bg-[#daefe9] px-2 text-[#165b50] sm:ms-0 sm:mt-1 sm:table">↻ 순환 경로</span>}
                          </p>
                          <div>
                            <h3 className="flex flex-wrap items-baseline gap-x-2 text-lg font-bold break-keep">
                              <span>{from.safe_label}<span className="sr-only">에서</span></span>
                              <span><span aria-hidden="true" className="text-accent">→ </span>{to.safe_label}<span className="sr-only">로</span></span>
                            </h3>
                            <a className={link} href={`${timeline(eventLine)}#event-${event.id}`}>{event.title}</a>
                            <details>
                              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent">전환과 사건의 출처</summary>
                              <ul className="divide-y divide-rule">{evidence("전환", edge)}{evidence("사건", event)}</ul>
                            </details>
                          </div>
                        </article>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : lines.length > 1 && <p role="status" className="mt-6 text-muted">현재 범위에서 확인된 전환이 없습니다.</p>}
          </>
        )}
      </ReadingPanel>
    </main>
  );
}
