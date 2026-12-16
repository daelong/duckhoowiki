import Link from "next/link";
import { notFound } from "next/navigation";
import { cmsTableLabels, cmsTableNames, cmsTemplates, type CmsTable } from "@/lib/cms-contract";
import { readCmsContext, readCmsRows, readRevisions } from "@/server/cms";
import { cmsMetadata, requireCmsAccess } from "../cms-access";
import { DraftEditor } from "./editor";

const pageSize = 50;
const path = "/admin/content";

export async function generateMetadata() {
  return cmsMetadata("초안·출처 편집");
}

function contentHref(table: CmsTable, scope?: string, page = 1, id?: string) {
  const query = new URLSearchParams({ table });
  if (scope) query.set("continuityId", scope);
  if (page > 1) query.set("page", String(page));
  if (id) query.set("id", id);
  return `${path}?${query}`;
}

function pageNumber(value: string | string[] | undefined) {
  const page = Number(value ?? 1);
  if (Array.isArray(value) || !Number.isInteger(page) || page < 1 || page > 100_000) notFound();
  return page;
}

type ContentPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ContentPage({ searchParams }: ContentPageProps) {
  await requireCmsAccess();
  const params = await searchParams;
  const table = cmsTableNames.find((name) => name === (params.table ?? "entities"));
  const page = pageNumber(params.page);
  if (!table || Array.isArray(params.continuityId) || Array.isArray(params.id)) notFound();

  const context = await readCmsContext();
  const titles = new Map(context.works.map(({ id, title }) => [id, title]));
  const defaultScope = context.continuities.find(({ slug }) => slug === "original") ?? context.continuities[0];
  const scope = params.continuityId || defaultScope?.id;
  const currentScope = context.continuities.find(({ id }) => id === scope);
  if (scope && !currentScope) notFound();

  const scoped = table !== "works" && table !== "continuities";
  const hasLocation = !scoped || Boolean(scope);
  const [records, chapters] = await Promise.all([
    hasLocation ? readCmsRows(table, scoped ? scope : undefined, (page - 1) * pageSize) : [],
    scoped && scope ? readCmsContext(scope).then((data) => data.chapters) : [],
  ]);
  const visible = records.slice(0, pageSize);
  const selected = visible.find(({ id }) => id === params.id);
  const revisions = selected ? await readRevisions(table, selected.id) : [];
  const previewWork = context.works.find(({ id }) => id === currentScope?.work_id);
  const listHref = contentHref(table, scope, page);
  const targetWorkId = currentScope?.work_id ?? (context.works.length === 1 ? context.works[0]?.id : undefined);
  const startValues = table === "continuities" && targetWorkId
    ? { ...cmsTemplates[table], work_id: targetWorkId }
    : cmsTemplates[table];

  return (
    <main className="catalog-container py-8 sm:py-14">
      <Link href="/admin" prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">관리자 CMS</Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">초안·출처 편집</h1>
      {currentScope && previewWork && scoped && (
        <form method="get" action={`/works/${previewWork.slug}/recap`} target="_blank" className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="continuity" value={currentScope.slug} />
          <label className="grid min-w-0 gap-1 text-sm font-semibold">독자 화면 · {currentScope.safe_label}
            <select name="upTo" className="min-h-11 min-w-0 max-w-full rounded-lg border border-rule bg-surface px-3">
              {chapters.map((chapter) => <option key={chapter.id} value={chapter.sequence}>{chapter.label}</option>)}
            </select>
          </label>
          <button className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent">공개된 복귀 요약 미리보기</button>
        </form>
      )}

      <form action={path} className="my-6 grid items-end gap-3 border-y border-rule py-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto]">
        <div className="grid min-w-0 gap-1 text-sm font-semibold">
          <label htmlFor="content-scope">설정 기준</label>
          <select id="content-scope" name="continuityId" defaultValue={scope ?? ""} className="min-h-11 w-full min-w-0 rounded-lg border border-rule bg-surface px-3 text-sm font-medium">
            {!context.continuities.length && <option value="">등록된 설정 기준 없음</option>}
            {context.continuities.map(({ id, work_id, safe_label }) => (
              <option key={id} value={id}>{titles.get(work_id) ?? work_id} / {safe_label}</option>
            ))}
          </select>
        </div>
        <div className="grid min-w-0 gap-1 text-sm font-semibold">
          <label htmlFor="content-table">편집 항목</label>
          <select id="content-table" name="table" defaultValue={table} className="min-h-11 w-full min-w-0 rounded-lg border border-rule bg-surface px-3 text-sm font-medium">
            {cmsTableNames.map((name) => <option key={name} value={name}>{cmsTableLabels[name]}</option>)}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent hover:bg-surface">목록 보기</button>
      </form>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <section className="min-w-0 rounded-2xl border border-rule bg-surface p-4 sm:p-5" aria-labelledby="record-list-title">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="record-list-title" className="text-lg font-bold">{cmsTableLabels[table]} 목록</h2>
            {hasLocation && <Link href={`${listHref}#draft-editor-title`} prefetch={false} className="inline-flex min-h-11 items-center rounded-md border border-rule px-3 text-sm font-semibold text-accent">새 초안</Link>}
          </header>
          {visible.length ? (
            <ul role="list" className="mt-2 divide-y divide-rule border-y border-rule">
              {visible.map((row) => (
                <li key={row.id}>
                  <Link href={`${contentHref(table, scope, page, row.id)}#draft-editor-title`} prefetch={false} aria-current={row.id === selected?.id ? "page" : undefined} className="grid min-h-11 items-center gap-1 px-2 py-2 text-sm font-semibold text-accent [overflow-wrap:anywhere] hover:bg-canvas aria-[current=page]:bg-canvas">
                    {row.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{hasLocation ? "이 페이지에 표시할 항목이 없습니다." : "작품과 설정 기준을 먼저 등록해 주세요."}</p>
          )}
          {(page > 1 || records.length > pageSize) && (
            <nav aria-label="목록 페이지" className="mt-3 flex flex-wrap gap-x-4">
              {page > 1 && <Link href={contentHref(table, scope, page - 1)} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">이전 페이지</Link>}
              {records.length > pageSize && <Link href={contentHref(table, scope, page + 1)} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">다음 페이지</Link>}
            </nav>
          )}
        </section>

        {hasLocation && (
          <div className="grid min-w-0 gap-4">
            {params.id && !selected && <p role="status" className="text-sm text-muted">선택한 항목을 이 목록에서 찾을 수 없습니다.</p>}
            <DraftEditor key={`${table}:${scope ?? ""}:${selected?.id ?? "create"}:${selected?.status}`} table={table} scope={scoped ? scope : undefined} selected={selected} startValues={startValues} listHref={listHref} revisions={revisions} />
            {chapters.length > 0 && (
              <details className="rounded-xl border border-rule bg-surface px-4">
                <summary className="cursor-pointer py-3 text-sm font-semibold text-accent">등록 회차 확인</summary>
                <ul role="list" className="mb-3 max-h-48 space-y-2 overflow-auto text-sm text-muted">
                  {chapters.map(({ id, label, sequence, part_key, part_episode_no }) => (
                    <li key={id} className="[overflow-wrap:anywhere]">{label} · 공개 순서 {sequence}{part_key !== null && part_episode_no !== null && ` · ${part_key} ${part_episode_no}화`}</li>
                  ))}
                </ul>
              </details>
            )}
            {table === "continuities" && context.works.length > 0 && (
              <details className="rounded-xl border border-rule bg-surface px-4">
                <summary className="cursor-pointer py-3 text-sm font-semibold text-accent">작품 ID 확인</summary>
                <ul role="list" className="mb-3 max-h-48 space-y-2 overflow-auto text-sm text-muted">
                  {context.works.map(({ id, title }) => <li key={id} className="[overflow-wrap:anywhere]">{title} · <code>{id}</code></li>)}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
