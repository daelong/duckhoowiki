"use client";

import {
  Background, BaseEdge, Handle, MarkerType, Panel, Position, ReactFlow, useReactFlow,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import { graphKindLabels, relationLabels, type GraphData } from "@/lib/relationship-graph";
import styles from "./flow-canvas.module.css";

type LabeledEdge = Edge<{ bend: number }, "relation">;
type EntryNode = Node<{ name: string; kind: GraphData["nodes"][number]["kind"] }, "entry">;
const undirected = new Set(["ALLY_OF", "ENEMY_OF", "SIBLING_OF"]);
const opposite = { [Position.Left]: Position.Right, [Position.Right]: Position.Left, [Position.Top]: Position.Bottom, [Position.Bottom]: Position.Top };

function EntryCard({ data }: NodeProps<EntryNode>) {
  return (
    <>
      {Object.values(Position).map((side) => (
        <div key={side} aria-hidden="true">
          <Handle id={`from-${side}`} type="source" position={side} />
          <Handle id={`to-${side}`} type="target" position={side} />
        </div>
      ))}
      <small>{graphKindLabels[data.kind]}</small><strong>{data.name}</strong>
    </>
  );
}

const nodeTypes = { entry: EntryCard };

function RelationEdge({ id, sourceX, sourceY, targetX, targetY, label, markerEnd, data, selected }: EdgeProps<LabeledEdge>) {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const length = Math.hypot(dx, dy) || 1;
  const bend = data?.bend ?? 0;
  const controlX = (sourceX + targetX) / 2 - (dy / length) * bend;
  const controlY = (sourceY + targetY) / 2 + (dx / length) * bend;
  return (
    <BaseEdge id={id} markerEnd={markerEnd} path={`M ${sourceX},${sourceY} Q ${controlX},${controlY} ${targetX},${targetY}`}
      label={label} labelX={(sourceX + 2 * controlX + targetX) / 4} labelY={(sourceY + 2 * controlY + targetY) / 4}
      labelShowBg labelBgPadding={[6, 3]} labelBgBorderRadius={6}
      labelStyle={{ fill: "#251b38", fontWeight: 700, fontSize: 13 }} labelBgStyle={{ fill: "#fffdff", fillOpacity: 1 }}
      style={{ stroke: selected ? "#554195" : "#786998", strokeWidth: selected ? 3 : 1.75 }} />
  );
}

const edgeTypes = { relation: RelationEdge };

function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel position="top-right" className={styles.controls}>
      <button type="button" onClick={() => void zoomIn()} aria-label="확대">+</button>
      <button type="button" onClick={() => void zoomOut()} aria-label="축소">−</button>
      <button type="button" onClick={() => void fitView({ padding: 0.18 })}>맞춤</button>
    </Panel>
  );
}

type FlowProps = Pick<GraphData, "nodes" | "edges"> & {
  focusId: string;
  edgeId: string | null;
  onEdgeSelect: (id: string | null) => void;
  onFocus: (id: string) => void;
};

export default function FlowCanvas({ nodes, edges, focusId, edgeId, onEdgeSelect, onFocus }: FlowProps) {
  const neighbors = nodes.filter(({ id }) => id !== focusId);
  const radius = Math.max(245, neighbors.length * 44);
  const names = new Map(nodes.map(({ id, name }) => [id, name]));
  const directions = new Map<string, Position>();
  const flowNodes: EntryNode[] = nodes.map(({ id, name, kind }) => {
    const center = id === focusId;
    const angle = center ? 0 : Math.PI * 2 * neighbors.findIndex((item) => item.id === id) / neighbors.length;
    const x = center ? 0 : Math.cos(angle) * radius;
    const y = center ? 0 : Math.sin(angle) * radius;
    const towardCenter = Math.abs(x) >= Math.abs(y)
      ? (x > 0 ? Position.Left : Position.Right)
      : (y > 0 ? Position.Top : Position.Bottom);
    directions.set(id, towardCenter);
    return {
      id, type: "entry", position: { x, y }, className: center ? styles.center : styles.node,
      data: { name, kind },
      ariaLabel: `${name} (${graphKindLabels[kind]})`, focusable: false,
    };
  });

  const byNeighbor = new Map<string, GraphData["edges"]>();
  for (const edge of edges) {
    const id = edge.from === focusId ? edge.to : edge.from;
    const parallel = byNeighbor.get(id) ?? [];
    parallel.push(edge);
    byNeighbor.set(id, parallel);
  }
  const flowEdges: LabeledEdge[] = [...byNeighbor].flatMap(([neighbor, parallel]) => parallel.map((edge, index) => {
    const direction = edge.from === focusId ? 1 : -1;
    const inward = directions.get(neighbor) ?? Position.Left;
    const outward = opposite[inward];
    const label = relationLabels[edge.type];
    return {
      id: edge.id, source: edge.from, target: edge.to, type: "relation", label,
      sourceHandle: `from-${direction === 1 ? outward : inward}`, targetHandle: `to-${direction === 1 ? inward : outward}`,
      ariaLabel: `${names.get(edge.from)} · ${label} · ${names.get(edge.to)}`,
      markerEnd: undirected.has(edge.type) ? undefined : { type: MarkerType.ArrowClosed, color: "#786998" },
      data: { bend: (index - (parallel.length - 1) / 2) * 68 * direction },
      selected: edgeId === edge.id, focusable: false,
    };
  }));

  return (
    <section aria-label="관계도 캔버스" className={styles.canvas}>
      <ReactFlow nodes={flowNodes} edges={flowEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} nodeOrigin={[0.5, 0.5]}
        fitView fitViewOptions={{ padding: 0.18, maxZoom: 1.1 }} minZoom={0.04} maxZoom={2.5}
        nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} zoomOnScroll={false}
        onNodeClick={(_, node) => { if (node.id !== focusId) onFocus(node.id); }}
        onEdgeClick={(_, edge) => onEdgeSelect(edge.id === edgeId ? null : edge.id)}
        onPaneClick={() => onEdgeSelect(null)}>
        <Background color="#d9cfea" gap={20} />
        <ZoomControls />
      </ReactFlow>
    </section>
  );
}
