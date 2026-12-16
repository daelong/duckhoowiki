import Link from "next/link";
import { readCmsContext } from "@/server/cms";
import { cmsMetadata, requireCmsAccess } from "../cms-access";
import { ImportForm } from "./import-form";

export async function generateMetadata() {
  return cmsMetadata("JSON 가져오기");
}

export default async function ImportPage() {
  await requireCmsAccess();
  const { works, continuities } = await readCmsContext();
  const titles = new Map(works.map(({ id, title }) => [id, title]));
  const initialScope = (continuities.find(({ slug }) => slug === "original") ?? continuities[0])?.id;
  const options = continuities.map(({ id, work_id, safe_label }) => ({
    id, label: `${titles.get(work_id) ?? work_id} / ${safe_label}`,
  }));

  return (
    <main className="catalog-container py-8 sm:py-14">
      <Link href="/admin" prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">관리자 CMS</Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">JSON 가져오기</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">설정 기준을 선택하고 저장 전 검증 결과를 확인하세요.</p>
      {initialScope ? (
        <ImportForm options={options} initialScope={initialScope} />
      ) : (
        <div className="mt-6 max-w-2xl rounded-xl border border-rule bg-surface p-5">
          <p className="text-sm text-muted">설정 기준을 먼저 등록해 주세요.</p>
          <Link href="/admin/content?table=continuities" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">설정 기준 편집</Link>
        </div>
      )}
    </main>
  );
}
