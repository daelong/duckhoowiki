"use client";

import { useLayoutEffect, useState, type FormEvent, type ReactNode } from "react";
import type { ReadingEdition } from "@/lib/reading-scope";
import type { WorldQuery } from "@/lib/world-contract";

const field = "min-h-11 w-full min-w-0 rounded-lg border border-rule bg-surface px-2 text-base font-medium text-ink";
const action = "inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-accent underline underline-offset-4";

function read(key: string, blockedValue: string | null = null) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return blockedValue;
  }
}

function savedSequence(key: string, edition: ReadingEdition) {
  const saved = read(`${key}:${edition.slug}`);
  return edition.chapters.find((chapter) => String(chapter.sequence) === saved)?.sequence ?? 0;
}

type Props = {
  query: WorldQuery;
  path: string;
  editions: ReadingEdition[];
  keep: Record<string, string>;
  children: ReactNode;
};

export function ReadingControls({ query, path, editions, keep, children }: Props) {
  const key = `duckhoowiki:reading:${query.work}`;
  const [edition, setEdition] = useState(editions.find((item) => item.slug === query.continuity)!);
  const [upTo, setUpTo] = useState(query.upTo);
  const [pending, setPending] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  useLayoutEffect(() => {
    function resume(traversal: boolean) {
      const params = new URLSearchParams(window.location.search);
      // Direct links win. Older history entries must not reopen a wider range.
      if (!traversal && [...params.keys()].some((name) => name !== "continuity")) return false;
      // If storage is blocked, restore the current edition's safe overview on history traversal.
      const saved = traversal ? read(key, query.continuity) : params.get("continuity") ?? read(key);
      const target = editions.find((item) => item.slug === saved);
      if (!target) return false;
      const sequence = savedSequence(key, target);
      if (target.slug === query.continuity && typeof query.upTo === "number") {
        if (sequence === query.upTo || (traversal && query.upTo < sequence)) return false;
      }
      setPending(true);
      window.location.replace(`${path}?${new URLSearchParams({ continuity: target.slug, upTo: String(sequence) })}`);
      return true;
    }
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (!resume(navigation?.type === "back_forward") && window.location.hash && document.activeElement === document.body) {
      // A streamed detail can still be hidden when the browser first follows the fragment.
      document.querySelector<HTMLElement>(":target[tabindex='-1']")?.focus();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted && !resume(true)) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [editions, key, path, query]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (upTo !== "all") {
      try {
        window.localStorage.setItem(`${key}:${edition.slug}`, String(upTo));
        window.localStorage.setItem(key, edition.slug);
      } catch {
        // The explicit URL still works when storage is unavailable.
      }
    }
    // A fresh document cancels any previous navigation and discards the old graph and detail state.
    const params = new URLSearchParams({ continuity: edition.slug, upTo: String(upTo) });
    if (edition.slug === query.continuity) {
      for (const [name, value] of Object.entries(keep)) params.set(name, value);
      if (upTo === query.upTo && query.line) params.set("line", query.line);
    }
    setPending(true);
    const destination = `${path}?${params}`;
    if (edition.slug !== query.continuity || query.upTo === "all" || (typeof upTo === "number" && upTo < query.upTo)) {
      window.location.replace(destination);
    } else {
      window.location.assign(destination);
    }
  }

  async function copyScope() {
    const url = new URL(window.location.href);
    url.searchParams.set("continuity", query.continuity);
    url.searchParams.set("upTo", String(query.upTo));
    try {
      await navigator.clipboard.writeText(url.href);
      setCopyStatus("링크를 복사했습니다.");
    } catch {
      setCopyStatus(url.href);
    }
  }

  const all = new URLSearchParams({ continuity: query.continuity, upTo: "all", ...keep });
  if (query.line) all.set("line", query.line);
  const changed = edition.slug !== query.continuity || upTo !== query.upTo;
  return (
    <>
      <section aria-label="공개 범위" className="mt-5 rounded-xl border border-rule bg-surface p-3 sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <form action={path} method="get" onSubmit={apply} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:w-auto sm:grid-cols-[minmax(10rem,13rem)_minmax(10rem,13rem)_auto]">
            <label className="col-span-2 grid min-w-0 gap-1 text-sm font-semibold text-muted sm:col-span-1">설정 기준
              <select className={field} name="continuity" value={edition.slug} onChange={(event) => {
                const next = editions.find((item) => item.slug === event.target.value)!;
                setEdition(next);
                setUpTo(next.slug === query.continuity ? query.upTo : savedSequence(key, next));
                setCopyStatus("");
              }}>
                {editions.map((item) => <option key={item.slug} value={item.slug}>{item.label}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-semibold text-muted">읽은 회차
              <select name="upTo" value={upTo} className={field} onChange={(event) => {
                setUpTo(Number(event.target.value));
                setCopyStatus("");
              }}>
                <option value={0}>아직 읽지 않음</option>
                {edition.chapters.map(({ sequence, label }) => <option key={sequence} value={sequence}>{label}</option>)}
                {upTo === "all" && <option value="all">전체 공개</option>}
              </select>
            </label>
            <button type="submit" className="min-h-11 cursor-pointer rounded-lg bg-accent px-3 font-semibold text-white hover:bg-[#44337b]">
              {path.endsWith("/recap") ? "요약 보기" : "적용"}
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-x-4">
            {query.upTo !== "all" && !changed && <a href={`${path}?${all}`} className={action}>전체 보기 (스포일러 포함)</a>}
            {!changed && <button type="button" onClick={copyScope} className={action}>링크 복사</button>}
          </div>
        </div>
        <p role="status" className="text-sm text-muted empty:hidden [overflow-wrap:anywhere]">
          {pending ? "공개 범위를 변경하고 있습니다." : changed ? "선택한 범위를 적용해 주세요." : copyStatus}
        </p>
      </section>
      {!pending && !changed && children}
    </>
  );
}
