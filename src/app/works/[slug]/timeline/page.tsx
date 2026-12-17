import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseTimelineQuery, type Timeline } from "@/lib/timeline";
import { supportsTowerExplorer } from "@/lib/world-structure";
import { getTimeline } from "@/server/timeline";
import { ReadingPanel, overviewHref } from "../reading-panel";

const title = "사건 타임라인";
export const metadata: Metadata = { title, robots: { index: false, follow: false } };

const precision = { exact: "시점 확인", estimated: "추정 시점", relative: "상대 순서", unknown: "시점 미상" };
const placeRoles = { location: "장소", origin: "출발지", destination: "도착지" };
const textLink = "inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4";
const field = "min-h-11 min-w-0 rounded-lg border border-rule bg-surface px-3";
const submit = "min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b]";

type Entry = Timeline["events"][number];

function Evidence({ label, value }: { label: string; value: Entry["evidence"] }) {
  const { source, revealSequence } = value;
  return (
    <li className="py-2 text-sm text-muted">
      <span className="font-semibold text-ink">{label}</span> · 공개 순서 {revealSequence}
      <div>{source.url
        ? <a className={textLink} href={source.url} rel="noreferrer">{source.safe_label}</a>
        : source.safe_label} {source.locator}</div>
    </li>
  );
}

export default async function TimelinePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((entry) => search.append(name, entry));
    else if (value !== undefined) search.append(name, value);
  }
  const query = parseTimelineQuery(slug, search);
  if (!query) notFound();
  const result = await getTimeline(query);
  if (result.kind !== "ok") notFound();

  const { work, scope, order, demo, locationsAvailable, events, characters, location } = result.data;
  const { continuity, upTo } = scope;
  const reviewed = continuity === "original-kr";
  const tower = supportsTowerExplorer(slug, continuity);
  const person = characters.find((item) => item.id === query.character);
  const base = `/works/${slug}`;
  const path = `${base}/timeline`;
  const range = { continuity, upTo: String(upTo), ...(query.world.line && { line: query.world.line }) };
  const filter: Record<string, string> = person ? { character: person.id } : location ? { location: location.id } : {};
  const release = (seq: number) => reviewed ? `공개 순서 ${seq}` : `${seq}회차 공개`;
  const known = events.filter((event) => event.story_order !== null);
  const unknown = events.filter((event) => event.story_order === null);

  function timelineList(entries: Entry[]) {
    return (
      <ol className="mt-6">
        {entries.map((event) => (
          <li key={event.id} className="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 pb-8 before:absolute before:start-[7px] before:top-3 before:h-full before:w-0.5 before:bg-rule last:before:hidden sm:grid-cols-[7.5rem_1rem_minmax(0,1fr)] sm:before:start-[139px]">
            <span className="col-start-2 row-start-1 text-sm font-bold leading-6 text-accent tabular-nums sm:col-start-1 sm:text-end">
              {release(event.evidence.revealSequence)}
            </span>
            <span aria-hidden="true" className="z-10 col-start-1 row-start-1 mt-1 size-4 rounded-full border-[3px] border-accent bg-surface sm:col-start-2" />
            <article id={`event-${event.id}`} tabIndex={-1} className="col-start-2 mt-1 min-w-0 scroll-mt-5 target:bg-surface sm:col-start-3 sm:row-start-1 sm:mt-0">
              <h3 className="text-xl leading-6 font-bold tracking-tight">{event.title}</h3>
              <p className="mt-2 text-sm text-muted">
                {event.story_order === null ? "순서 불명" : precision[event.time_precision]}
                {event.story_order === null && event.time_precision === "estimated" && " · 추정 시점"}
                {event.story_time_label && ` · ${event.story_time_label}`}
              </p>
              {event.summary && <p className="mt-3 leading-relaxed whitespace-pre-line">{event.summary}</p>}
              {event.places.map(({ id, role, name, floor, evidence }) => (
                <div key={`${id}:${role}:${evidence.source.id}`} className="mt-2 flex flex-wrap items-center gap-x-3 border-s-2 border-accent bg-surface px-3 text-sm">
                  <span className="text-muted">{placeRoles[role]}</span>
                  {floor && <a className={textLink} href={`${base}/world?${new URLSearchParams({ ...range, ...(tower && { view: "floors" }), space: floor.id })}#space-detail`}>
                    {floor.number === null ? "층 번호 미상" : `${floor.number}층`} · {floor.name}
                  </a>}
                  {floor?.id !== id && <a className={textLink} href={`${base}/world?${new URLSearchParams({ ...range, space: id })}#space-detail`}>{name}</a>}
                  {evidence.revealSequence > event.evidence.revealSequence && <span className="text-muted">{release(evidence.revealSequence)}</span>}
                </div>
              ))}
              {event.participants.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 text-sm">
                  <span className="text-muted">참여 인물</span>
                  {event.participants.map(({ id, name, evidence }, i) => (
                    <span key={i} className="text-muted">
                      <a className={textLink} href={`${base}/encyclopedia?${new URLSearchParams({ ...range, entry: id })}#entry-detail`}>{name}</a>
                      {evidence.revealSequence > event.evidence.revealSequence && ` · 참여는 ${release(evidence.revealSequence)}`}
                    </span>
                  ))}
                </div>
              )}
              <details className="mt-2 border-b border-rule">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent">출처와 공개 시점</summary>
                <ul className="divide-y divide-rule">
                  <Evidence label="사건" value={event.evidence} />
                  {event.participants.map((p, i) => <Evidence key={i} label={`${p.name} 참여`} value={p.evidence} />)}
                  {event.places.map((p, i) => <Evidence key={i} label={`${p.name} · ${placeRoles[p.role]}`} value={p.evidence} />)}
                </ul>
              </details>
            </article>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <main className="catalog-container py-8 [overflow-wrap:anywhere] sm:py-12">
      <nav aria-label="현재 위치" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted">
        <a className={textLink} href={overviewHref(query.world)}>{work.title}</a> / <span aria-current="page">{title}</span>
      </nav>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {(demo || reviewed) && <p className="mt-3 text-sm text-muted">{demo ? "가상 테스트 자료" : "한국어 원작 검수본"}</p>}

      <ReadingPanel query={query.world} section="timeline" keep={{ order }}>
        {range.line && <p className="mb-4 text-sm font-semibold text-accent">세계선 · {range.line}</p>}
        <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <aside className="min-w-0 rounded-xl border border-rule bg-surface p-4 lg:col-start-2 lg:row-start-1">
            <h2 className="font-bold">{tower ? "인물별 등반 경로" : "인물별 방문 기록"}</h2>
            {!locationsAvailable ? <p role="status" className="mt-2 text-sm text-muted">장소 정보가 준비되지 않아 방문 기록을 표시할 수 없습니다.</p>
              : characters.length > 0 ? (
                <form action={path} method="get" className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  {Object.entries({ ...range, order }).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
                  <select aria-label="인물 선택" className={field} name="character" defaultValue={person?.id}>
                    {characters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                  <button className={submit} type="submit">보기</button>
                </form>
              ) : <p className="mt-2 text-sm text-muted">현재 범위에서 선택할 수 있는 인물이 없습니다.</p>}
            {locationsAvailable && <p className="mt-3 text-sm leading-relaxed break-keep text-muted">인물과 장소가 함께 확인된 사건만 방문 기록에 표시합니다.</p>}
          </aside>
          <section className="min-w-0 lg:col-start-1 lg:row-start-1" aria-label="사건 목록">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{person ? `${person.name}의 방문 기록` : location ? `${location.name}의 사건` : "전체 사건"}</h2>
              <nav aria-label="사건 정렬" className="flex rounded-xl border border-rule bg-surface p-1 text-sm">
                {(["story", "release"] as const).map((choice) => (
                  <a key={choice} aria-current={order === choice ? "page" : undefined}
                    className="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-accent aria-[current=page]:bg-accent aria-[current=page]:text-white"
                    href={`${path}?${new URLSearchParams({ ...range, ...filter, order: choice })}`}>
                    {choice === "story" ? "발생순" : "공개순"}
                  </a>
                ))}
              </nav>
            </div>
            {(person || location) && <a className={textLink} href={`${path}?${new URLSearchParams({ ...range, order })}`}>전체 사건으로 돌아가기</a>}
            {events.length === 0 ? (
              <p role="status" className="mt-6 border-y border-rule py-8 leading-relaxed text-muted">
                {person || location ? "현재 범위에서 확인된 방문 기록이 없습니다." : "공개된 사건이 없습니다. 읽은 회차를 설정해 보세요."}
              </p>
            ) : order === "release" ? timelineList(events) : (
              <>
                {known.length > 0 && timelineList(known)}
                {unknown.length > 0 && <><h2 className="mt-6 text-lg font-bold">순서 불명</h2>{timelineList(unknown)}</>}
              </>
            )}
          </section>
        </div>
      </ReadingPanel>
    </main>
  );
}
