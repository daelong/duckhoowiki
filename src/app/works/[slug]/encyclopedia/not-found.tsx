import Link from "next/link";

export default function EncyclopediaNotFound() {
  return (
    <main className="catalog-container py-16">
      <h1 className="mb-3 text-3xl font-bold tracking-tight">항목을 찾을 수 없습니다</h1>
      <p className="text-muted">작품, 백과 분류, 읽은 회차를 확인해 주세요.</p>
      <Link href="/works" className="mt-3 inline-flex min-h-11 items-center text-accent underline">전체 작품 보기</Link>
    </main>
  );
}
