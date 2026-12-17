import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { workTypeLabels } from "../../../lib/work-catalog";
import { parseWorldQuery } from "@/lib/world-contract";
import { getWorkOverview } from "../../../server/catalog";
import { getReadingOptions } from "@/server/reading-scope";
import { resolveWorldScope } from "@/server/world";
import { ReadingPanel } from "./reading-panel";

const readOverview = cache(getWorkOverview);
type DetailProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: DetailProps): Promise<Metadata> {
  const { slug } = await params;
  const work = await readOverview(slug).catch(() => null);
  if (!work) return { title: "작품 정보", robots: { index: false, follow: false } };

  return { title: work.title, description: work.safe_summary || undefined };
}

export default async function WorkDetailPage({ params, searchParams }: DetailProps & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const key of ["continuity", "upTo", "line"]) {
    const value = raw[key];
    if (Array.isArray(value)) notFound();
    if (value !== undefined) search.set(key, value);
  }
  const query = parseWorldQuery(slug, search);
  if (!query) notFound();
  const [work, editions] = await Promise.all([readOverview(slug), getReadingOptions(slug)]);
  if (!work) notFound();
  if (!search.size && editions.length && !editions.some((item) => item.slug === "original")) {
    query.continuity = editions[0].slug;
  }
  const edition = editions.find((item) => item.slug === query.continuity);
  if (search.size && !edition) notFound();
  if (typeof query.upTo === "number" && query.upTo > 0 && !edition?.chapters.some((item) => item.sequence === query.upTo)) notFound();
  if (query.line && (await resolveWorldScope(query)).kind !== "ok") notFound();
  const reviewed = work.safe_summary.startsWith("[로컬 테스트]") && editions.some((item) => item.slug === "original-kr");

  return (
    <main className="catalog-container py-8 sm:py-14">
      <nav aria-label="현재 위치" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href="/works" className="inline-flex min-h-11 items-center text-accent hover:underline">작품 목록</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="[overflow-wrap:anywhere]">{work.title}</span>
      </nav>

      <article className="max-w-4xl overflow-hidden rounded-2xl border border-rule bg-surface shadow-[0_4px_18px_#251b3808]">
        <div className="border-b border-rule bg-[#fbf8ff] p-5 sm:p-9">
          <p className="mb-3 inline-flex rounded-sm bg-canvas px-2.5 py-1 text-sm font-semibold text-accent">{workTypeLabels[work.type]}</p>
          <h1 className="text-[clamp(2.15rem,1.5rem+2.6vw,4rem)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">{work.title}</h1>
          {work.safe_aliases.length > 0 && <p className="mt-2 text-base text-muted [overflow-wrap:anywhere] sm:text-lg">{work.safe_aliases.join(", ")}</p>}
          {work.creator_credit && (
            <dl className="mt-4 flex flex-wrap gap-2 text-sm">
              <dt className="text-muted">작가</dt>
              <dd className="font-semibold [overflow-wrap:anywhere]">{work.creator_credit}</dd>
            </dl>
          )}
        </div>

        <section aria-labelledby="work-overview" className="p-5 sm:p-9">
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 id="work-overview" className="text-xl font-bold tracking-tight">작품 개요</h2>
            <span className="rounded-sm bg-canvas px-2.5 py-1 text-sm font-semibold text-accent">0회차</span>
          </div>
          {reviewed ? (
            <p className="max-w-prose leading-relaxed">
              <a href={`/works/${slug}/recap?continuity=original-kr&upTo=${query.continuity === "original-kr" ? query.upTo : 0}`} className="font-semibold text-accent underline underline-offset-4">한국어 원작 1부 검수본</a>에서
              읽은 회차까지의 사건과 인물 관계를 확인하세요. 가상 자료는 별도로 선택할 수 있습니다.
            </p>
          ) : work.safe_summary ? (
            <p className="max-w-prose whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{work.safe_summary}</p>
          ) : <p className="text-muted">공개된 작품 소개가 없습니다.</p>}
          <p className="mt-5 text-sm leading-relaxed text-muted">스포일러 없는 개요입니다.</p>
          <ReadingPanel query={query} />
        </section>
      </article>
    </main>
  );
}
