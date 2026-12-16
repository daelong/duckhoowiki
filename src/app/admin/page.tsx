import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getAdminAccess } from "@/server/admin";

const readAdminPageAccess = cache(getAdminAccess);

export async function generateMetadata(): Promise<Metadata> {
  const access = await readAdminPageAccess();
  return {
    title: access.kind === "admin" ? "관리자 CMS" : undefined,
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage() {
  const access = await readAdminPageAccess();
  if (access.kind === "anonymous") redirect("/admin/login");
  if (access.kind !== "admin") notFound();

  return (
    <main className="catalog-container py-10 sm:py-16">
      <section aria-labelledby="admin-heading" className="max-w-3xl rounded-2xl border border-rule bg-surface p-5 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 id="admin-heading" className="text-3xl font-bold tracking-tight sm:text-4xl">관리자 CMS</h1>
          <form action="/api/admin/session" method="post">
            <button type="submit" className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent hover:bg-canvas">
              로그아웃
            </button>
          </form>
        </header>
        <nav aria-label="CMS 메뉴" className="mt-5 grid border-t border-rule pt-2">
          <Link href="/admin/content" prefetch={false} className="grid min-h-11 items-center border-b border-rule py-3 font-semibold text-accent hover:underline">초안·출처 편집</Link>
          <Link href="/admin/import" prefetch={false} className="grid min-h-11 items-center border-b border-rule py-3 font-semibold text-accent hover:underline">JSON 가져오기</Link>
          <Link href="/admin/reports" prefetch={false} className="grid min-h-11 items-center py-3 font-semibold text-accent hover:underline">오류 제보</Link>
        </nav>
      </section>
    </main>
  );
}
