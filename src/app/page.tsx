export default function HomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 sm:px-10 sm:py-28">
      <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">덕후위키</h1>
      <p className="mt-5 max-w-xl break-keep text-base leading-relaxed text-muted sm:text-lg">
        만화·웹툰·애니메이션의 세계관, 사건과 인물 관계를 탐색하는 위키입니다.
      </p>

      <section aria-labelledby="first-work" className="mt-14 border-t border-rule pt-6">
        <h2 id="first-work" className="text-sm font-semibold text-accent">
          첫 탐색 작품
        </h2>
        <p className="mt-2 text-2xl font-semibold">신의 탑</p>
        <p className="mt-2 text-sm text-muted">한국어 원작 웹툰 1부를 준비하고 있습니다.</p>
      </section>
    </main>
  );
}
