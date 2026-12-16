import type { Metadata } from "next";
import { AdminLoginForm } from "./form";

export const metadata: Metadata = {
  title: "관리자 로그인",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <main className="catalog-container py-10 sm:py-16">
      <section aria-labelledby="login-heading" className="mx-auto max-w-md rounded-2xl border border-rule bg-surface p-5 sm:p-8">
        <h1 id="login-heading" className="text-3xl font-bold tracking-tight">관리자 로그인</h1>
        <AdminLoginForm />
      </section>
    </main>
  );
}
