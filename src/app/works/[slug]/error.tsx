"use client";

import Link from "next/link";

export default function WorkOverviewError({ reset }: { reset: () => void }) {
  return (
    <main className="catalog-container py-16">
      <h1 className="mb-3 text-3xl font-bold tracking-tight">작품을 불러오지 못했습니다</h1>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={reset} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white">다시 시도</button>
        <Link href="/works" className="inline-flex min-h-11 items-center text-accent underline">전체 작품 보기</Link>
      </div>
    </main>
  );
}
