"use client";

export default function RelationshipsError({ reset }: { reset: () => void }) {
  return (
    <main className="catalog-container py-10">
      <h1 className="text-2xl font-bold">관계도를 불러오지 못했습니다</h1>
      <button onClick={reset} type="button" className="mt-4 min-h-11 rounded-lg bg-accent px-4 font-semibold text-white">다시 시도</button>
    </main>
  );
}
