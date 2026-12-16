import Link from "next/link";
import { notFound } from "next/navigation";
import { getRecap } from "@/server/recap";

export const metadata = { title: "복귀 요약", robots: { index: false, follow: false } };

const relationLabels = {
  ALLY_OF: "동료", ENEMY_OF: "적대", SIBLING_OF: "형제자매", PARENT_OF: "부모",
  MENTOR_OF: "스승", MEMBER_OF: "소속", USES_ABILITY: "사용 능력",
  SEEKS: "찾는 대상", TESTS: "시험 대상", ACCOMPANIES: "동행",
} as const;

export default async function RecapPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, input] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const key of ["upTo", "continuity", "line"]) {
    const value = input[key];
    if (Array.isArray(value)) notFound();
    if (value !== undefined) search.set(key, value);
  }
  const result = await getRecap(slug, search);
  if (!result) notFound();

  const { upTo, continuity, line, labels } = result;
  const { work, events, relationships, entities, sources } = result.data;
  const local = work.safe_summary.startsWith("[로컬 테스트]");
  const names = new Map(entities.map((entity) => [entity.id, entity.safe_name]));
  const evidence = new Map(sources.map((source) => [source.id, source]));
  const relations = relationships.flatMap((relationship) => {
    const kind = relationship.relation_type;
    if (!Object.hasOwn(relationLabels, kind)) return [];
    const from = names.get(relationship.from_entity_id);
    const to = names.get(relationship.to_entity_id);
    if (!from || !to) return [];
    return [{ ...relationship, from, to, label: relationLabels[kind as keyof typeof relationLabels] }];
  });

  function citation(id: string, sequence: number) {
    const source = evidence.get(id);
    if (!source) return null;
    return <p className="mt-2 text-sm text-muted">{labels?.get(sequence) ?? `${sequence}회차`} 공개 · {source.url
      ? <a className="text-accent underline underline-offset-4" href={source.url} rel="noreferrer">{source.safe_label}</a>
      : source.safe_label}</p>;
  }

  return (
    <main className="catalog-container py-8 sm:py-14">
      <Link href={`/works/${work.slug}`} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">{work.title}</Link>
      <h1 className="mt-2 text-3xl font-bold">복귀 요약</h1>
      {labels ? <p className="mt-2 text-muted">한국어 원작 웹툰 1부에서 확인한 장면만 정리했습니다. 2화는 도입부까지 담았습니다.</p>
        : local && <p className="mt-2 text-sm text-muted">스포일러 차단을 시험하는 합성 데이터입니다.</p>}
      <form method="get" className="my-6 flex flex-wrap items-end gap-3">
        <input type="hidden" name="continuity" value={continuity} />
        {line && <input type="hidden" name="line" value={line} />}
        <label className="grid gap-1 text-sm font-semibold">
          읽은 회차
          {labels ? (
            <select name="upTo" defaultValue={upTo} className="min-h-11 w-40 rounded-lg border border-rule bg-surface px-3">
              {Array.from(labels, ([sequence, label]) => <option key={sequence} value={sequence}>{label}</option>)}
            </select>
          ) : <input name="upTo" type="number" min={0} max={2147483647} required defaultValue={upTo} className="min-h-11 w-36 rounded-lg border border-rule bg-surface px-3" />}
        </label>
        <button className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white">요약 보기</button>
      </form>
      {labels && !events.length && !relations.length ? (
        <p role="status" className="max-w-3xl border-y border-rule py-6 text-muted">
          {upTo === 0 ? "마지막으로 읽은 회차를 선택하면 그때까지의 사건과 인물 관계를 볼 수 있어요."
            : "여기까지 공개된 사건과 인물 관계가 없습니다."}
        </p>
      ) : <div className="grid max-w-4xl gap-6 rounded-2xl border border-rule bg-surface p-5 sm:grid-cols-[1.2fr_1fr] sm:p-7">
        <section className="min-w-0">
          <h2 className="text-xl font-bold">기억할 사건</h2>
          {events.length ? <ul className="mt-4 space-y-6">{events.map((event) => <li key={event.id} className="[overflow-wrap:anywhere]">
            <p className="font-semibold">{event.title}</p>
            {event.summary && <p className="mt-1 leading-7 break-keep">{event.summary}</p>}
            {citation(event.source_id, event.reveal_seq)}
          </li>)}</ul> : <p className="mt-3 text-muted">이 회차까지 등록된 사건이 없습니다.</p>}
        </section>
        <section className="min-w-0 border-t border-rule pt-5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <h2 className="text-xl font-bold">기억할 관계</h2>
          {relations.length ? <ul className="mt-4 space-y-6">{relations.map((relation) => <li key={relation.id} className="[overflow-wrap:anywhere]">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {relation.from} <span className="inline-flex items-center gap-1 rounded-md bg-canvas px-2 py-1 text-sm text-accent">{relation.label} →</span> {relation.to}
            </p>
            {citation(relation.source_id, relation.reveal_seq)}
          </li>)}</ul> : <p className="mt-3 text-muted">이 회차까지 등록된 관계가 없습니다.</p>}
        </section>
      </div>}
      {local && work.slug === "tower-of-god" && <Link prefetch={false} className="mt-5 inline-flex min-h-11 items-center text-sm text-muted underline" href={labels ? `/works/${slug}/recap?continuity=original` : `/works/${slug}/recap`}>
        {labels ? "합성 데이터로 테스트하기" : "복귀 요약 처음으로"}
      </Link>}
    </main>
  );
}
