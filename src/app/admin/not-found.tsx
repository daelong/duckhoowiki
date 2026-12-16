import Link from "next/link";

export default function AdminNotFound() {
  return (
    <main className="catalog-container py-16">
      <h1 className="text-3xl font-bold tracking-tight">페이지를 찾을 수 없습니다</h1>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent underline">홈으로 이동</Link>
    </main>
  );
}
