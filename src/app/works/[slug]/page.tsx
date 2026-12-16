import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { workTypeLabels } from "../../../lib/work-catalog";
import { supportsTowerExplorer } from "../../../lib/world-structure";
import { getWorkOverview } from "../../../server/catalog";
import { findReviewedEdition } from "../../../server/recap";

const readOverview = cache(getWorkOverview);
type DetailProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: DetailProps): Promise<Metadata> {
  const { slug } = await params;
  const work = await readOverview(slug).catch(() => null);
  if (!work) return { title: "작품 정보", robots: { index: false, follow: false } };

  return { title: work.title, description: work.safe_summary || undefined };
}

export default async function WorkDetailPage({ params }: DetailProps) {
  const { slug } = await params;
  const work = await readOverview(slug);
  if (!work) notFound();
  const reviewed = work.safe_summary.startsWith("[로컬 테스트]") && await findReviewedEdition(slug);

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
            <p className="max-w-prose leading-relaxed">복귀 요약에서 한국어 원작 1부의 사건과 인물 관계를 읽은 회차까지 확인하세요. 세계관 구조와 백과는 아직 테스트 자료입니다.</p>
          ) : work.safe_summary ? (
            <p className="max-w-prose whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{work.safe_summary}</p>
          ) : <p className="text-muted">공개된 작품 소개가 없습니다.</p>}
          <p className="mt-5 text-sm leading-relaxed text-muted">스포일러 없는 개요입니다.</p>
          <nav aria-label="세계관 탐색" className="mt-5 flex flex-wrap gap-2.5">
            <Link href={`/works/${work.slug}/recap${reviewed ? "?continuity=original-kr" : ""}`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-[#44337b]">복귀 요약</Link>
            <Link href={`/works/${work.slug}/world`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-4 text-sm font-semibold text-accent hover:bg-canvas">
              세계관 구조
            </Link>
            {supportsTowerExplorer(work.slug, "original") && (
              <Link href={`/works/${work.slug}/world?view=floors`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-[#44337b]">
                Tower Explorer
              </Link>
            )}
            <Link href={`/works/${work.slug}/encyclopedia`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-4 text-sm font-semibold text-accent hover:bg-canvas">
              인물·조직·설정 백과
            </Link>
            <Link href={`/works/${work.slug}/relationships`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-4 text-sm font-semibold text-accent hover:bg-canvas">
              관계도
            </Link>
          </nav>
        </section>
      </article>
    </main>
  );
}
