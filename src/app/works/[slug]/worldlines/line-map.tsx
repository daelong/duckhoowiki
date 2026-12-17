"use client";

import {
  Background, BaseEdge, Handle, MarkerType, Panel, Position, ReactFlow, useReactFlow,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import { transitionLabels, type WorldlinesData } from "@/lib/worldlines";

type LineNode = Node<{ label: string; href: string; active: boolean; release: string }, "line">;
type Arc = Edge<{ height: number }, "arc">;

function Line({ data }: NodeProps<LineNode>) {
  return (
    <>
      {[Position.Top, Position.Bottom].map((side) => (
        <div key={side} aria-hidden="true">
          <Handle type="source" id={side} position={side} style={{ opacity: 0, left: "65%" }} />
          <Handle type="target" id={side} position={side} style={{ opacity: 0, left: "35%" }} />
        </div>
      ))}
      <a href={data.href} aria-current={data.active ? "page" : undefined}
        className="block w-52 rounded-xl border-2 border-accent bg-surface px-3 py-3 text-center text-accent shadow-sm hover:bg-canvas aria-[current=page]:bg-accent aria-[current=page]:text-white">
        <span className="block text-xs">{data.release}</span>
        <strong className="block truncate">{data.label}</strong>
      </a>
    </>
  );
}

function Transition({ id, sourceX, targetX, sourceY, targetY, markerEnd, data, label }: EdgeProps<Arc>) {
  const bend = (data?.height ?? 60) * 4 / 3;
  return (
    <BaseEdge id={id} markerEnd={markerEnd} style={{ stroke: "#645198", strokeWidth: 2 }}
      path={`M ${sourceX},${sourceY} C ${sourceX},${sourceY + bend} ${targetX},${targetY + bend} ${targetX},${targetY}`}
      label={label} labelX={(sourceX + targetX) / 2} labelY={(sourceY + targetY) / 2 + bend * 0.75}
      labelBgPadding={[9, 5]} labelBgBorderRadius={6} labelBgStyle={{ fill: "#eee8ff", fillOpacity: 1 }}
      labelStyle={{ fill: "#413074", fontSize: 13, fontWeight: 700, cursor: "pointer", pointerEvents: "all" }} />
  );
}

const nodeTypes = { line: Line };
const edgeTypes = { arc: Transition };

function Controls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel position="bottom-right" className="flex divide-x divide-rule rounded-lg border border-rule bg-surface font-semibold text-accent">
      <button type="button" aria-label="확대" className="size-11 cursor-pointer" onClick={() => void zoomIn()}>+</button>
      <button type="button" aria-label="축소" className="size-11 cursor-pointer" onClick={() => void zoomOut()}>−</button>
      <button type="button" className="cursor-pointer px-3 text-sm" onClick={() => void fitView({ maxZoom: 1, padding: 0.2 })}>맞춤</button>
    </Panel>
  );
}

type MapProps = Pick<WorldlinesData, "transitions"> & { lines: (LineNode["data"] & { id: string })[] };

export function LineMap({ lines, transitions }: MapProps) {
  const nodes: LineNode[] = lines.map(({ id, ...data }, index) => ({
    id, data, type: "line", position: { x: index * 416, y: 0 }, focusable: false,
  }));
  const order = new Map(nodes.map(({ id }, i) => [id, i]));
  const parallel = new Map<string, number>();
  const edges: Arc[] = transitions.map(({ id, from_line_id: source, to_line_id: target, transition_type, reveal_seq }) => {
    const delta = order.get(target)! - order.get(source)!;
    const side = delta < 0 ? Position.Bottom : Position.Top;
    const pair = `${source}:${target}`;
    const level = parallel.get(pair) ?? 0;
    parallel.set(pair, level + 1);
    const height = 60 + 38 * (Math.max(0, Math.abs(delta) - 1) + level);
    return {
      id, source, target, type: "arc", sourceHandle: side, targetHandle: side, focusable: false,
      label: `${transitionLabels[transition_type]} · ${reveal_seq}`, data: { height: delta < 0 ? height : -height },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#645198" },
    };
  });

  return (
    <section aria-label="세계선 지도" className="hidden h-80 overflow-hidden rounded-xl border border-rule bg-surface md:block">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} nodeOrigin={[0.5, 0.5]}
        fitView fitViewOptions={{ maxZoom: 1, padding: 0.2 }} minZoom={0.02} maxZoom={2}
        nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} zoomOnScroll={false}
        onEdgeClick={(_, edge) => { window.location.hash = `transition-${edge.id}`; }}>
        <Background color="#d9cfea" gap={20} />
        <Controls />
      </ReactFlow>
    </section>
  );
}
