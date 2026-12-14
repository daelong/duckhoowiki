import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { parseWorldQuery } from "@/lib/world-contract";
import { buildWorldStructure, supportsTowerExplorer } from "@/lib/world-structure";
import { getWorld } from "@/server/world";
import styles from "./world.module.css";

export const metadata: Metadata = {
  title: "세계관 탐색",
  robots: { index: false, follow: false },
};

type WorldPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type View = "structure" | "floors";
type Space = ReturnType<typeof buildWorldStructure>["nodes"][number];

function floorLabel(space: Space) {
  return space.floorNumber === null ? "층 번호 미상" : `${space.floorNumber}층`;
}

export default async function WorldPage({ params, searchParams }: WorldPageProps) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(rawSearch)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(key, entry));
    else if (value !== undefined) search.append(key, value);
  }

  const requestedView = search.get("view");
  const requestedSpace = search.get("space");
  const query = parseWorldQuery(slug, search);
  if (!query || search.getAll("view").length > 1 || search.getAll("space").length > 1) notFound();
  if (requestedView !== null && requestedView !== "floors" && requestedView !== "structure") notFound();

  const result = await getWorld(query);
  if (result.kind !== "ok") notFound();

  const { work, scope, worldlines } = result.data;
  const { nodes, rootIds, floorIds, sources } = buildWorldStructure(result.data);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const selected = requestedSpace === null ? undefined : nodeById.get(requestedSpace);
  if (requestedSpace !== null && !selected) notFound();

  const hasFloorView = supportsTowerExplorer(work.slug, scope.continuity);
  const view: View = hasFloorView && requestedView === "floors" ? "floors" : "structure";
  const title = view === "floors" ? "Tower Explorer" : "세계관 구조";
  const worldPath = `/works/${work.slug}/world`;
  const retainContinuity = scope.continuity !== "original" || search.has("continuity");
  const retainRange = scope.upTo !== 0 || search.has("upTo");
  const continuityLabel = scope.continuity === "original" ? "원작" : scope.continuity === "anime" ? "애니메이션" : scope.continuity;
  const requestedLine = query.line;
  const lineLabel = requestedLine && worldlines.find((line) => line.slug === requestedLine)?.safe_label;
  const sourceList = selected ? sources.filter((source) => selected.sourceIds.includes(source.id)) : [];
  const nearby = selected ? [
    { label: "상위 공간", spaces: nodes.filter((node) => node.childIds.includes(selected.id)) },
    { label: "하위 공간", spaces: selected.childIds.flatMap((id) => nodeById.get(id) ?? []) },
  ] : [];

  function href(nextView: View, space?: string) {
    const next = new URLSearchParams();
    if (retainContinuity) next.set("continuity", scope.continuity);
    if (retainRange) next.set("upTo", String(scope.upTo));
    if (requestedLine) next.set("line", requestedLine);
    if (nextView === "floors") next.set("view", "floors");
    if (space) next.set("space", space);
    const searchValue = next.toString();
    return `${worldPath}${searchValue ? `?${searchValue}` : ""}${space ? "#space-detail" : ""}`;
  }

  function spaceLink(node: Space) {
    return (
      <Link href={href(view, node.id)} prefetch={false} aria-current={selected?.id === node.id ? "location" : undefined} className={styles.spaceLink}>
        {node.isFloor && <span className={styles.floorNumber}>{floorLabel(node)}</span>}
        <span className="min-w-0 [overflow-wrap:anywhere]">{node.name}</span>
      </Link>
    );
  }

  const expanded = new Set<string>();
  function spaceList(ids: string[], showHierarchy: boolean): ReactNode {
    return (
      <ul role="list" className={showHierarchy ? styles.tree : styles.floorList}>
        {ids.map((id) => {
          const node = nodeById.get(id);
          if (!node) return null;
          const showChildren = showHierarchy && node.childIds.length > 0 && !expanded.has(id);
          expanded.add(id);
          return <li key={id}>{spaceLink(node)}{showChildren && spaceList(node.childIds, true)}</li>;
        })}
      </ul>
    );
  }

  const listTitle = view === "floors" ? "층별 목록" : "공간 목록";
  const listIds = view === "floors" ? floorIds : rootIds;
  const scopeLabel = scope.upTo === "all" ? "전체 공개" : `${scope.upTo}회차`;

  return (
    <main className="catalog-container py-8 sm:py-14">
      <nav aria-label="현재 위치" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href="/works" className="inline-flex min-h-11 items-center text-accent hover:underline">작품 목록</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/works/${work.slug}`} className="inline-flex min-h-11 items-center text-accent [overflow-wrap:anywhere] hover:underline">{work.title}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{title}</span>
      </nav>

      <header className="mb-6 grid min-w-0 items-end gap-5 border-b border-rule pb-6 sm:mb-8 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h1 className="text-[clamp(2.2rem,1.5rem+2.8vw,4.15rem)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <div className="flex flex-wrap gap-2"><dt className="text-muted">설정 기준</dt><dd className="font-semibold [overflow-wrap:anywhere]">{continuityLabel}</dd></div>
            <div className="flex flex-wrap gap-2"><dt className="text-muted">공개 범위</dt><dd className="font-semibold text-accent">{scopeLabel}</dd></div>
            {lineLabel && <div className="flex flex-wrap gap-2"><dt className="text-muted">세계선</dt><dd className="font-semibold [overflow-wrap:anywhere]">{lineLabel}</dd></div>}
          </dl>
        </div>
        <form action={worldPath} method="get" className="grid max-w-xs grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1">
          {retainContinuity && <input type="hidden" name="continuity" value={scope.continuity} />}
          {view === "floors" && <input type="hidden" name="view" value={view} />}
          <label htmlFor="reading-scope" className="col-span-2 text-sm font-semibold">읽은 회차</label>
          <input id="reading-scope" name="upTo" type="number" inputMode="numeric" min={0} max={2147483647} step={1} required defaultValue={scope.upTo === "all" ? undefined : scope.upTo} className="min-h-11 min-w-0 rounded-lg border border-rule bg-surface px-3" />
          <button type="submit" className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b]">적용</button>
        </form>
      </header>

      {hasFloorView && (
        <nav aria-label="탐색 보기" className="mb-5 flex flex-wrap gap-2.5">
          <Link href={href("structure", selected?.id)} prefetch={false} aria-current={view === "structure" ? "page" : undefined} className={styles.viewLink}>세계관 구조</Link>
          <Link href={href("floors", selected?.id)} prefetch={false} aria-current={view === "floors" ? "page" : undefined} className={styles.viewLink}>Tower Explorer</Link>
        </nav>
      )}

      <div className={`grid min-w-0 items-start gap-5 ${selected ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]" : "max-w-3xl"}`}>
        <section aria-labelledby="space-list-title" className="min-w-0 rounded-2xl border border-rule bg-surface p-4 sm:p-6">
          <h2 id="space-list-title" className="mb-4 text-xl font-bold tracking-tight">{listTitle}</h2>
          {listIds.length > 0 ? spaceList(listIds, view === "structure") : (
            <p className="text-muted">{view === "floors" ? "현재 공개 범위에서 볼 수 있는 층이 없습니다." : "현재 공개 범위에서 볼 수 있는 공간이 없습니다."}</p>
          )}
        </section>

        {selected && (
          <section id="space-detail" aria-labelledby="space-detail-title" tabIndex={-1} className="min-w-0 scroll-mt-4 rounded-2xl border border-rule bg-surface p-4 sm:p-6">
            <p className="mb-2 text-sm font-semibold text-accent">{selected.isFloor ? floorLabel(selected) : selected.kind === "world" ? "세계" : "장소"}</p>
            <h2 id="space-detail-title" className="text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{selected.name}</h2>
            {selected.descriptions.map((description, index) => <p key={index} className="mt-3 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{description}</p>)}
            {selected.aliases.length > 0 && (
              <dl className="mt-4 text-sm">
                <dt className="font-semibold text-muted">별칭</dt>
                <dd className="mt-1 [overflow-wrap:anywhere]">{selected.aliases.join(", ")}</dd>
              </dl>
            )}
            {nearby.map(({ label, spaces }) => (
              spaces.length > 0 && (
                <div key={label} className="mt-5 border-t border-rule pt-4">
                  <h3 className="mb-2 text-sm font-bold">{label}</h3>
                  <ul role="list" className="grid gap-2">{spaces.map((space) => <li key={space.id}>{spaceLink(space)}</li>)}</ul>
                </div>
              )
            ))}
            {sourceList.length > 0 && (
              <div className="mt-5 border-t border-rule pt-4">
                <h3 className="mb-2 text-sm font-bold">출처</h3>
                <ul role="list" className="grid gap-2 text-sm">
                  {sourceList.map((source) => (
                    <li key={source.id} className="[overflow-wrap:anywhere]">
                      {source.url ? (
                        <a href={source.url} className="inline-flex min-h-11 items-center font-semibold text-accent underline">{source.safe_label}</a>
                      ) : <span className="font-semibold">{source.safe_label}</span>}
                      {source.locator && <span className="block text-muted">{source.locator}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
