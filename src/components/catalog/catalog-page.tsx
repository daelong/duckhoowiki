import Link from "next/link";
import { Suspense } from "react";
import { parseCatalogQuery, type CatalogQuery } from "../../lib/work-catalog";
import { listWorks } from "../../server/catalog";
import { SearchForm } from "./search-form";
import { CatalogNotice, WorkList } from "./work-list";

type CatalogPath = "/search" | "/works";
type PageSearch = Record<string, string | string[] | undefined>;

function catalogUrl(path: CatalogPath, query: CatalogQuery, cursor?: string) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.type) params.set("type", query.type);
  if (cursor) params.set("cursor", cursor);
  return params.size > 0 ? `${path}?${params}` : path;
}

async function CatalogResults({ path, query }: { path: CatalogPath; query: CatalogQuery }) {
  const result = await listWorks(query).catch(() => null);
  if (!result) {
    return (
      <CatalogNotice title="작품을 불러오지 못했습니다">
        <a href={catalogUrl(path, query, query.cursor)} className="inline-flex min-h-11 items-center text-accent underline">다시 시도</a>
      </CatalogNotice>
    );
  }

  if (result.works.length === 0) {
    const filtered = query.q.length > 0 || Boolean(query.type);
    return (
      <CatalogNotice title={filtered ? "검색 결과가 없습니다" : "표시할 작품이 없습니다"}>
        {filtered && <p>검색어를 입력하거나 유형을 바꿔 보세요.</p>}
        {(filtered || query.cursor) && (
          <Link href="/works" className="inline-flex min-h-11 items-center text-accent underline">전체 작품 보기</Link>
        )}
      </CatalogNotice>
    );
  }

  return (
    <>
      <WorkList works={result.works} />
      {(query.cursor || result.nextCursor) && (
        <nav aria-label="작품 목록 페이지" className="mt-6 flex flex-wrap gap-3">
          {query.cursor && <Link href={catalogUrl(path, query)} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-4 text-accent hover:border-accent">처음 페이지</Link>}
          {result.nextCursor && <Link href={catalogUrl(path, query, result.nextCursor)} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-4 text-accent hover:border-accent">다음 페이지</Link>}
        </nav>
      )}
    </>
  );
}

export function CatalogPage({ path, search }: { path: CatalogPath; search: PageSearch }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === "string") params.append(key, value);
    else value?.forEach((entry) => params.append(key, entry));
  }
  const query = parseCatalogQuery(params);
  const isSearch = path === "/search";

  return (
    <main className="catalog-container py-10 sm:py-16">
      <h1 className="mb-6 text-[clamp(2rem,1.4rem+2.2vw,3.5rem)] leading-tight font-bold tracking-tight">
        {isSearch ? "작품 검색" : "작품 목록"}
      </h1>
      <SearchForm action={path} query={query?.q} type={query?.type} showType />
      <section aria-labelledby="catalog-results" className="mt-10 border-t border-rule pt-6">
        <h2 id="catalog-results" className="mb-4 text-xl font-bold tracking-tight">{isSearch ? "검색 결과" : "공개 작품"}</h2>
        {query ? (
          <Suspense key={params.toString()} fallback={<p role="status" className="text-muted">작품을 불러오는 중입니다.</p>}>
            <CatalogResults path={path} query={query} />
          </Suspense>
        ) : <CatalogNotice title="검색할 수 없는 조건입니다"><p>제목 또는 별칭을 입력해 다시 검색하세요.</p></CatalogNotice>}
      </section>
    </main>
  );
}
