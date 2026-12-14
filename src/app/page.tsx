import Link from "next/link";
import { Suspense } from "react";
import { SearchForm } from "../components/catalog/search-form";
import { CatalogNotice, WorkList } from "../components/catalog/work-list";
import { listWorks } from "../server/catalog";

async function PublicWorks() {
  const result = await listWorks({ q: "" }).catch(() => null);
  if (!result) return <CatalogNotice title="작품을 불러오지 못했습니다"><a href="/" className="inline-flex min-h-11 items-center text-accent underline">다시 시도</a></CatalogNotice>;
  if (result.works.length === 0) return <CatalogNotice title="공개된 작품이 없습니다" />;
  return <WorkList works={result.works} />;
}

export default function HomePage() {
  return (
    <main className="catalog-container pb-16">
      <div className="max-w-3xl pt-14 pb-12 sm:pt-23 sm:pb-16">
        <h1 className="text-[clamp(2.6rem,1.8rem+3vw,5rem)] leading-tight font-bold tracking-tight">덕후위키</h1>
        <p className="mt-4 max-w-xl break-keep text-base leading-relaxed text-muted sm:text-lg">
          만화·웹툰·애니메이션의 세계관, 사건과 인물 관계를 탐색하는 위키입니다.
        </p>
        <div className="mt-7 max-w-xl">
          <SearchForm />
        </div>
      </div>

      <section aria-labelledby="public-works" className="border-t border-rule pt-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="public-works" className="text-2xl font-bold tracking-tight">공개 작품</h2>
          <Link href="/works" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">전체 작품 보기</Link>
        </div>
        <Suspense fallback={<p role="status" className="text-muted">작품을 불러오는 중입니다.</p>}>
          <PublicWorks />
        </Suspense>
      </section>
    </main>
  );
}
