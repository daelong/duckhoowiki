import Link from "next/link";

export default function WorkNotFound() {
  return (
    <main className="catalog-container py-16">
      <h1 className="mb-3 text-3xl font-bold tracking-tight">작품을 찾을 수 없습니다</h1>
      <Link href="/works" className="inline-flex min-h-11 items-center text-accent underline">전체 작품 보기</Link>
    </main>
  );
}
