import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getAdminAccess } from "@/server/admin";
import { handleReport, readReports, reportStatus } from "@/server/reports";
import { cmsMetadata, requireCmsAccess } from "../cms-access";

export function generateMetadata() {
  return cmsMetadata("오류 제보");
}

async function closeReport(form: FormData) {
  "use server";
  const access = await getAdminAccess();
  if (access.kind !== "admin") notFound();
  const ok = await handleReport(access.userId, form);
  redirect(ok ? "/admin/reports?result=done" : "/admin/reports?result=failed");
}

const labels = { open: "접수", resolved: "수정 완료", dismissed: "반려" };
const filters = z.object({
  status: reportStatus.default("open"),
  page: z.string().regex(/^[1-9]\d{0,4}$/).transform(Number).optional().default(1),
});

export default async function ReportsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCmsAccess();
  const params = await searchParams;
  const parsed = filters.safeParse(params);
  if (!parsed.success) notFound();
  const { status, page } = parsed.data;
  const reports = await readReports(status, page);

  return (
    <main className="catalog-container py-8 sm:py-14">
      <Link href="/admin" prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">관리자 CMS</Link>
      <h1 className="text-3xl font-bold">오류 제보</h1>
      <nav aria-label="제보 상태" className="mt-5 flex flex-wrap gap-4 border-b border-rule">
        {reportStatus.options.map((item) => (
          <Link key={item} href={`/admin/reports?status=${item}`} prefetch={false} aria-current={item === status ? "page" : undefined}
            className="inline-flex min-h-11 items-center text-accent aria-[current=page]:border-b-2 aria-[current=page]:font-bold">{labels[item]}</Link>
        ))}
      </nav>
      {params.result === "done" && <p role="status" className="mt-4">처리 결과를 저장했습니다.</p>}
      {params.result === "failed" && <p role="alert" className="mt-4">저장하지 못했습니다. 접수 상태와 처리 사유를 확인해 주세요.</p>}
      {!reports.length && <p className="py-6 text-muted">이 상태의 제보가 없습니다.</p>}
      <ul className="max-w-3xl divide-y divide-rule">
        {reports.slice(0, 20).map((report) => (
          <li key={report.id} className="grid gap-3 py-6 [overflow-wrap:anywhere]">
            <p className="text-sm text-muted">{report.created_at.slice(0, 10)} · {report.target_kind === "events" ? "사건" : "관계"} <code>{report.target_id}</code></p>
            <p className="whitespace-pre-line">{report.sanitized_message}</p>
            {status === "open" ? (
              <form action={closeReport} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={report.id} />
                <label className="grid min-w-0 grow gap-1 text-sm">처리 사유
                  <input name="reason" required maxLength={500} className="min-h-11 min-w-0 rounded-lg border border-rule bg-surface px-3" />
                </label>
                <button name="status" value="resolved" className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white">수정 완료</button>
                <button name="status" value="dismissed" className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent">반려</button>
              </form>
            ) : <p className="text-sm text-muted">처리 사유 · {report.reason}</p>}
          </li>
        ))}
      </ul>
      <nav aria-label="제보 페이지" className="flex gap-4 text-accent">
        {page > 1 && <Link href={`?status=${status}&page=${page - 1}`}>이전 페이지</Link>}
        {reports.length > 20 && <Link href={`?status=${status}&page=${page + 1}`}>다음 페이지</Link>}
      </nav>
    </main>
  );
}
