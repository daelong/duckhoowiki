import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  buildEncyclopedia, encyclopediaCategories,
  type EncyclopediaCategory, type EncyclopediaEntry, type EncyclopediaEvidence,
} from "@/lib/encyclopedia";
import { parseWorldQuery } from "@/lib/world-contract";
import { getWorld } from "@/server/world";

const title = "인물·조직·설정 백과";
export const metadata: Metadata = { title, robots: { index: false, follow: false } };

type EncyclopediaPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type EntryKind = EncyclopediaEntry["kind"];
type EntryLink = (category: EncyclopediaCategory, id?: string) => string;

const categoryLabels: Record<EncyclopediaCategory, string> = {
  characters: "등장인물", organizations: "조직", settings: "설정",
};
const groupKinds: Record<EncyclopediaCategory, readonly EntryKind[]> = {
  characters: ["character"], organizations: ["organization", "faction", "family"],
  settings: ["shinsu", "ability", "position", "rule"],
};
const kindLabels: Record<EntryKind, string> = {
  character: "등장인물", organization: "조직", faction: "세력", family: "가문",
  shinsu: "신수", ability: "능력", position: "포지션", rule: "규칙",
};
const factLabels = { description: "소개", alias: "별칭", position: "포지션" } as const;
const relationLabels = { membership: "소속", member: "구성원", ability: "사용 능력", user: "사용 인물" } as const;

function EvidenceLine({ evidence }: { evidence: EncyclopediaEvidence }) {
  const { revealSequence, source } = evidence;

  return (
    <div className="text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold tabular-nums text-accent">{revealSequence}회차 공개</span>
        <span>
          <span className="sr-only">출처 </span>
          {source.url ? <a href={source.url} className="font-medium text-accent underline">{source.safe_label}</a> : <span>{source.safe_label}</span>}
        </span>
      </div>
      {source.locator && <div>{source.locator}</div>}
    </div>
  );
}

function EntryDetail({ entry, href }: { entry: EncyclopediaEntry; href: EntryLink }) {
  return (
    <section id="entry-detail" aria-labelledby="entry-title" tabIndex={-1} className="min-w-0 scroll-mt-4 rounded-2xl border border-rule bg-surface p-5 sm:p-8">
      <header>
        <h2 id="entry-title" className="mb-3 text-2xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{entry.name}</h2>
        <EvidenceLine evidence={entry.evidence} />
      </header>

      {entry.classification && (
        <section className="mt-5 border-t border-rule pt-4">
          <h3 className="mb-2 font-semibold">분류</h3>
          <p className="mb-1">{kindLabels[entry.kind]}</p>
          <EvidenceLine evidence={entry.classification} />
        </section>
      )}

      {Object.entries(factLabels).map(([kind, label]) => {
        const facts = entry.facts.filter((fact) => fact.kind === kind);
        if (!facts.length) return null;

        return (
          <section key={kind} className="mt-5 border-t border-rule pt-4">
            <h3 className="mb-2 font-semibold">{label}</h3>
            <ul role="list" className="grid gap-3">
              {facts.map((fact) => (
                <li key={fact.id}>
                  <p className="mb-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{fact.value}</p>
                  <EvidenceLine evidence={fact.evidence} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {Object.entries(relationLabels).map(([kind, label]) => {
        const links = entry.links.filter((link) => link.kind === kind);
        if (!links.length) return null;

        return (
          <section key={kind} className="mt-5 border-t border-rule pt-4">
            <h3 className="font-semibold">{label}</h3>
            <ul role="list" className="grid gap-2">
              {links.map(({ id, target, evidence }) => (
                <li key={id}>
                  <Link href={href(target.category, target.id)} prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent underline [overflow-wrap:anywhere]">
                    {target.name}
                  </Link>
                  <EvidenceLine evidence={evidence} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

export default async function EncyclopediaPage({ params, searchParams }: EncyclopediaPageProps) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(rawSearch)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(key, entry));
    else if (value !== undefined) search.append(key, value);
  }

  const requestedCategory = search.get("category") ?? "characters";
  const category = encyclopediaCategories.find((option) => option === requestedCategory);
  const requestedEntry = search.get("entry");
  const query = parseWorldQuery(slug, search);
  if (!query || !category || search.getAll("category").length > 1 || search.getAll("entry").length > 1) notFound();

  const result = await getWorld(query);
  if (result.kind !== "ok") notFound();

  const { work, scope, worldlines } = result.data;
  const entries = buildEncyclopedia(result.data).filter((entry) => entry.category === category);
  const selected = entries.find((entry) => entry.id === requestedEntry);
  if (requestedEntry !== null && !selected) notFound();

  const path = `/works/${work.slug}/encyclopedia`;
  const retainContinuity = scope.continuity !== "original" || search.has("continuity");
  const continuityLabel = scope.continuity === "original" ? "원작" : scope.continuity === "anime" ? "애니메이션" : scope.continuity;
  const lineLabel = query.line && worldlines.find((line) => line.slug === query.line)?.safe_label;
  const scopeLabel = scope.upTo === "all" ? "전체 공개" : `${scope.upTo}회차`;
  const listTitle = `${categoryLabels[category]} 목록`;

  function href(nextCategory: EncyclopediaCategory, id?: string) {
    const next = new URLSearchParams();
    if (retainContinuity) next.set("continuity", scope.continuity);
    if (scope.upTo !== 0 || search.has("upTo")) next.set("upTo", String(scope.upTo));
    if (query?.line) next.set("line", query.line);
    if (nextCategory !== "characters") next.set("category", nextCategory);
    if (id) next.set("entry", id);
    const searchValue = next.toString();
    return `${path}${searchValue ? `?${searchValue}` : ""}${id ? "#entry-detail" : ""}`;
  }

  return (
    <main className="catalog-container py-8 sm:py-14">
      <nav aria-label="현재 위치" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href="/works" className="inline-flex min-h-11 items-center text-accent hover:underline">작품 목록</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/works/${work.slug}`} className="inline-flex min-h-11 items-center text-accent [overflow-wrap:anywhere] hover:underline">{work.title}</Link>
      </nav>

      <header className="mb-5 grid min-w-0 items-end gap-5 border-b border-rule pb-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h1 className="text-[clamp(2rem,1.35rem+2.6vw,3.75rem)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <div className="flex flex-wrap gap-2"><dt className="text-muted">설정 기준</dt><dd className="font-semibold [overflow-wrap:anywhere]">{continuityLabel}</dd></div>
            <div className="flex flex-wrap gap-2"><dt className="text-muted">공개 범위</dt><dd className="font-semibold text-accent">{scopeLabel}</dd></div>
            {lineLabel && <div className="flex flex-wrap gap-2"><dt className="text-muted">세계선</dt><dd className="font-semibold [overflow-wrap:anywhere]">{lineLabel}</dd></div>}
          </dl>
        </div>
        <form action={path} method="get" className="grid max-w-xs grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1">
          {retainContinuity && <input type="hidden" name="continuity" value={scope.continuity} />}
          {category !== "characters" && <input type="hidden" name="category" value={category} />}
          <label htmlFor="reading-scope" className="col-span-2 text-sm font-semibold">읽은 회차</label>
          <input id="reading-scope" name="upTo" type="number" inputMode="numeric" min={0} max={2147483647} step={1} required defaultValue={scope.upTo === "all" ? undefined : scope.upTo} className="min-h-11 min-w-0 rounded-lg border border-rule bg-surface px-3" />
          <button type="submit" className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b]">적용</button>
        </form>
      </header>

      <nav aria-label="백과 분류" className="mb-5 flex flex-wrap gap-x-5 gap-y-1 border-b border-rule">
        {encyclopediaCategories.map((option) => (
          <Link key={option} href={href(option, option === category ? selected?.id : undefined)} prefetch={false} aria-current={option === category ? "page" : undefined} className="inline-flex min-h-11 items-center border-b-2 border-transparent px-1 font-semibold text-muted hover:text-accent aria-[current=page]:border-accent aria-[current=page]:text-accent">
            {categoryLabels[option]}
          </Link>
        ))}
      </nav>

      <div className={selected ? "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "max-w-3xl"}>
        <section aria-labelledby="entry-list-title" className="min-w-0 rounded-2xl border border-rule bg-surface p-4 sm:p-6">
          <h2 id="entry-list-title" className="mb-3 text-xl font-bold tracking-tight">{listTitle}</h2>
          {entries.length === 0 && <p className="text-muted">현재 공개 범위에서 볼 수 있는 항목이 없습니다.</p>}
          {groupKinds[category].map((kind) => {
            const group = entries.filter((entry) => entry.kind === kind);
            if (!group.length) return null;

            return (
              <div key={kind} className="not-first:mt-4">
                {category !== "characters" && <h3 className="text-sm font-semibold text-muted">{kindLabels[kind]}</h3>}
                <ul role="list" className="divide-y divide-rule">
                  {group.map((entry) => (
                    <li key={entry.id}>
                      <Link href={href(entry.category, entry.id)} prefetch={false} aria-current={entry.id === selected?.id ? "location" : undefined} className="flex min-h-11 items-center border-s-2 border-transparent px-2 py-2 font-semibold text-accent [overflow-wrap:anywhere] hover:bg-canvas aria-[current=location]:border-accent aria-[current=location]:bg-canvas">
                        {entry.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        {selected && <EntryDetail entry={selected} href={href} />}
      </div>
    </main>
  );
}
