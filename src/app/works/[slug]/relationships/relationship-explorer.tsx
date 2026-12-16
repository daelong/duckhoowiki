"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { graphKindLabels, relationLabels, type GraphData } from "@/lib/relationship-graph";

const FlowCanvas = dynamic(() => import("./flow-canvas"), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-muted">관계도를 불러오는 중입니다.</p>,
});

const desktopQuery = "(min-width: 768px)";
const isDesktop = () => window.matchMedia(desktopQuery).matches;
function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function Evidence({ evidence }: { evidence: GraphData["nodes"][number]["evidence"] }) {
  const { source, revealSequence } = evidence;
  return (
    <p className="text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">
      <span className="font-semibold">{revealSequence}회차 공개</span><span aria-hidden="true"> · </span>
      <span className="sr-only">출처 </span>
      {source.url ? <a href={source.url} className="text-accent underline">{source.safe_label}</a> : <span>{source.safe_label}</span>}
      {source.locator && <span className="block">{source.locator}</span>}
    </p>
  );
}

export function RelationshipExplorer({ data, focusPath }: { data: GraphData; focusPath: string }) {
  const [edgeId, selectEdge] = useState<string | null>(null);
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const nodes = new Map(data.nodes.map((node) => [node.id, node]));
  const focus = data.focus ? nodes.get(data.focus) : undefined;
  const focusHref = (id: string) => `${focusPath}&focus=${encodeURIComponent(id)}`;
  if (!focus) return <p className="rounded-xl border border-rule bg-surface p-4 text-muted">현재 범위에서 찾은 항목이 없습니다.</p>;

  return (
    <div className="grid min-w-0 gap-4">
      <section aria-labelledby="focus-name" className="rounded-xl border border-rule bg-surface px-4 py-3 sm:px-5">
        <p className="text-sm font-semibold text-accent">{graphKindLabels[focus.kind]}</p>
        <h3 id="focus-name" className="text-lg font-bold [overflow-wrap:anywhere]">{focus.name}</h3>
        <Evidence evidence={focus.evidence} />
        {focus.classification && <div className="mt-2"><p className="text-sm font-semibold">분류 근거</p><Evidence evidence={focus.classification} /></div>}
      </section>
      {desktop && (
        <FlowCanvas nodes={data.nodes} edges={data.edges} focusId={focus.id} edgeId={edgeId} onEdgeSelect={selectEdge}
          onFocus={(id) => window.location.assign(focusHref(id))} />
      )}
      <section aria-labelledby="relationship-list" className="min-w-0 rounded-xl border border-rule bg-surface p-4 sm:p-5">
        <h3 id="relationship-list" className="font-bold">관계 목록</h3>
        {data.truncated && <p className="mt-2 text-sm text-muted">표시 한도에 도달했습니다. 관계 필터로 범위를 좁힐 수 있습니다.</p>}
        {data.edges.length === 0 ? <p className="mt-2 text-muted">표시할 직접 관계가 없습니다.</p> : (
          <ul role="list" className="mt-2 grid gap-2">
            {data.edges.map((edge) => {
              const from = nodes.get(edge.from);
              const to = nodes.get(edge.to);
              if (!from || !to) return null;
              const neighbor = from.id === focus.id ? to : from;
              const active = edgeId === edge.id;
              return (
                <li key={edge.id} className={`min-w-0 rounded-lg border px-3 pb-3 [overflow-wrap:anywhere] ${active ? "border-accent bg-canvas" : "border-rule"}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <a href={focusHref(neighbor.id)} className="inline-flex min-h-11 items-center py-1 font-semibold text-accent underline">{neighbor.name}</a>
                    <span className="text-sm text-muted">{graphKindLabels[neighbor.kind]}</span>
                  </div>
                  <button type="button" aria-pressed={active} onClick={() => selectEdge(active ? null : edge.id)}
                    className="inline-flex min-h-11 items-center text-left text-sm font-semibold text-ink hover:underline">
                    {from.name} · {relationLabels[edge.type]} · {to.name}
                  </button>
                  <Evidence evidence={edge.evidence} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
