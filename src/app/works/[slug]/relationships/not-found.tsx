export default function RelationshipsNotFound() {
  return (
    <main className="catalog-container py-10">
      <h1 className="text-2xl font-bold">관계도를 찾을 수 없습니다</h1>
      <p className="mt-3 text-muted">작품이나 공개 범위를 다시 확인해 주세요.</p>
      <a href="/works" className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent underline">작품 목록</a>
    </main>
  );
}
