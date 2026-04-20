import '@xyflow/react/dist/style.css';
import React, { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BaseEdge,
  getBezierPath,
  Node,
  Edge,
  EdgeProps,
  NodeProps,
  Handle,
  Position,
  useInternalNode,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  InternalNode,
} from '@xyflow/react';

import { Contact, JobContextSetting, RelationshipStrength } from '@/types';
import { getJobContexts } from '@/api/contexts.api';

// ─── Strength colours ─────────────────────────────────────────────────────────

const strengthColor: Record<RelationshipStrength, string> = {
  green: '#16A34A',
  amber: '#D97706',
  red:   '#DC2626',
};

// ─── Floating edge geometry ───────────────────────────────────────────────────
// Calculates where a line from node-center to node-center should exit/enter
// each node's bounding box, so lines always emerge from the nearest edge face.

interface Point { x: number; y: number }

function nodeCenter(node: InternalNode): Point {
  const { x, y } = node.internals.positionAbsolute;
  const w = node.measured?.width  ?? 104;
  const h = node.measured?.height ?? 90;
  return { x: x + w / 2, y: y + h / 2 };
}

/** Returns the point on node's border that the line from `from` → `to` exits. */
function borderPoint(node: InternalNode, toward: Point, isCircle = false): Point {
  const c = nodeCenter(node);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;

  if (isCircle) {
    // For the circular "You" node (r ≈ 26px)
    const r = 26;
    const len = Math.sqrt(dx * dx + dy * dy);
    return { x: c.x + (dx / len) * r, y: c.y + (dy / len) * r };
  }

  // Rectangular node — find the face the line exits through
  const w = (node.measured?.width  ?? 104) / 2;
  const h = (node.measured?.height ?? 90)  / 2;
  const sx = Math.abs(dx) > 0 ? w / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 0 ? h / Math.abs(dy) : Infinity;
  const s  = Math.min(sx, sy);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

// ─── Custom edge: Floating bezier ────────────────────────────────────────────
// Uses the dominant exit direction (left/right/top/bottom) from each node
// center so React Flow's getBezierPath produces proper S/C curves — not the
// collinear control points that make outward-normal math look straight.

type FloatingEdgeData = {
  color: string;
  width: number;
  dashArray?: string;
};

/** Which face of a node should the edge exit/enter based on relative position */
function dominantPosition(from: Point, to: Point): Position {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? Position.Right : Position.Left;
  return dy >= 0 ? Position.Bottom : Position.Top;
}

function FloatingEdge({ id, source, target, data }: EdgeProps) {
  const src = useInternalNode(source);
  const tgt = useInternalNode(target);
  if (!src || !tgt) return null;

  const sc = nodeCenter(src);
  const tc = nodeCenter(tgt);

  // Border intersection points
  const s = borderPoint(src, tc, source === 'you');
  const t = borderPoint(tgt, sc, false);

  // Tangent directions at each end
  const sourcePosition = dominantPosition(sc, tc);
  const targetPosition = dominantPosition(tc, sc);

  const [path] = getBezierPath({
    sourceX:        s.x,
    sourceY:        s.y,
    sourcePosition,
    targetX:        t.x,
    targetY:        t.y,
    targetPosition,
    curvature:      0.35,
  });

  const { color, width, dashArray } = data as FloatingEdgeData;

  return (
    <BaseEdge
      id={id}
      path={path}
      style={{
        stroke:          color,
        strokeWidth:     width,
        strokeOpacity:   0.65,
        strokeDasharray: dashArray,
      }}
    />
  );
}

// ─── Score ring ───────────────────────────────────────────────────────────────

function ScoreBar({ score, strength }: { score: number; strength: RelationshipStrength }) {
  return (
    <div className="w-full h-1.5 rounded-full bg-stone-100 overflow-hidden">
      <div
        className="h-full rounded-full"
        style={{ width: `${score}%`, backgroundColor: strengthColor[strength] }}
      />
    </div>
  );
}

// ─── Custom node: Contact ─────────────────────────────────────────────────────

type ContactNodeData = {
  contact: Contact;
  isSelected: boolean;
  onSelect: (c: Contact) => void;
};

// Single centred target handle — floating edge ignores handle position anyway
const centreStyle: React.CSSProperties = {
  top: '50%', left: '50%',
  transform: 'translate(-50%, -50%)',
  opacity: 0, pointerEvents: 'none',
};

function ContactNode({ data }: NodeProps) {
  const { contact, isSelected, onSelect } = data as ContactNodeData;
  return (
    <>
      <Handle type="target" position={Position.Top} style={centreStyle} />
      <div
        onClick={() => onSelect(contact)}
        className={`bg-white rounded-xl border px-3 py-2.5 cursor-pointer transition-shadow select-none
          ${isSelected ? 'border-stone-500 shadow-md' : 'border-stone-200 hover:shadow-sm'}`}
        style={{ width: 104 }}
      >
        <p className="text-[11px] font-semibold text-stone-900 text-center leading-tight truncate mb-2"
           style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          {contact.name.split(' ')[0]}
        </p>
        <ScoreBar score={contact.relationshipScore} strength={contact.relationshipStrength} />
        {contact.hasOverdueFollowUp && (
          <span className="absolute top-2 right-2 w-1.5 h-1.5 bg-[#D97706] rounded-full" />
        )}
      </div>
    </>
  );
}

// ─── Custom node: Group ───────────────────────────────────────────────────────

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function GroupNode({ data }: NodeProps) {
  const { label, colour } = data as { label: string; colour: string };
  const display = label.replace(/_/g, ' ');
  return (
    <div
      className="relative w-full h-full rounded-2xl"
      style={{
        border:     `1.5px dashed ${colour}`,
        background: hexToRgba(colour, 0.07),
      }}
    >
      <p
        className="absolute top-3 left-4 text-[9px] font-black uppercase tracking-widest"
        style={{ fontFamily: 'Syne, ui-sans-serif', color: colour }}
      >
        {display}
      </p>
    </div>
  );
}

// ─── Custom node: You ─────────────────────────────────────────────────────────

function YouNode(_: NodeProps) {
  return (
    <>
      <Handle type="source" position={Position.Top} style={centreStyle} />
      <div className="rounded-full bg-[#EA580C] flex items-center justify-center shadow-md"
           style={{ width: 52, height: 52 }}>
        <span className="text-xs font-black text-white" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          You
        </span>
      </div>
    </>
  );
}

// ─── Node / edge builders ─────────────────────────────────────────────────────

const COLS      = 2;
const NODE_W    = 122;   // node width (104) + horizontal gap
const NODE_H    = 100;   // node height (~90) + vertical gap
const GP_TOP    = 48;    // room for group label
const GP_SIDE   = 16;
const GP_BOTTOM = 14;

function groupSize(count: number) {
  const cols = Math.min(count, COLS) || 1;
  const rows = Math.ceil(count / COLS) || 1;
  return {
    width:  GP_SIDE * 2 + cols * NODE_W,
    height: GP_TOP + rows * NODE_H + GP_BOTTOM,
  };
}

const DEFAULT_GROUP_COLOUR = '#6B7280';

function groupNode(
  id: string, label: string,
  position: { x: number; y: number },
  size: { width: number; height: number },
  colour: string,
): Node {
  return { id, type: 'groupNode', position, data: { label, colour }, style: { width: size.width, height: size.height }, selectable: false, zIndex: 0 };
}

function buildNodes(
  contacts: Contact[],
  contexts: JobContextSetting[],
  onSelect: (c: Contact) => void,
  selectedId: string | null,
): Node[] {
  // Group contacts by context slug — any slug not in contexts falls into an ad-hoc bucket
  const byCtx: Record<string, Contact[]> = {};
  contexts.forEach(ctx => { byCtx[ctx.slug] = []; });
  contacts.forEach(c => { (byCtx[c.jobContext] ??= []).push(c); });

  // Circular layout: groups orbit the You node at a fixed radius
  const CENTER = { x: 416, y: 296 };
  const RADIUS = 350;
  const n = contexts.length || 1;

  const groupNodes: Node[] = contexts.map((ctx, i) => {
    const angle = (2 * Math.PI * i / n) - Math.PI / 2; // start at top
    const size = groupSize(byCtx[ctx.slug]?.length ?? 0);
    const cx = CENTER.x + RADIUS * Math.cos(angle);
    const cy = CENTER.y + RADIUS * Math.sin(angle);
    return groupNode(
      `group-${ctx.slug}`,
      ctx.name,
      { x: Math.round(cx - size.width / 2), y: Math.round(cy - size.height / 2) },
      size,
      ctx.colorHex || DEFAULT_GROUP_COLOUR,
    );
  });

  const knownSlugs = new Set(contexts.map(ctx => ctx.slug));
  const contactNodes: Node[] = contacts
    .filter(contact => knownSlugs.has(contact.jobContext))
    .map(contact => {
    const group = byCtx[contact.jobContext] ?? [];
    const idx   = group.indexOf(contact);
    const col   = idx % COLS;
    const row   = Math.floor(idx / COLS);
    return {
      id:       contact.id,
      type:     'contactNode',
      parentId: `group-${contact.jobContext}`,
      extent:   'parent' as const,
      position: { x: GP_SIDE + col * NODE_W, y: GP_TOP + row * NODE_H },
      data:     { contact, isSelected: contact.id === selectedId, onSelect },
      zIndex:   5,
      selectable: false,
    };
  });

  return [
    { id: 'you', type: 'youNode', position: { x: 390, y: 270 }, data: {}, selectable: false, zIndex: 10 },
    ...groupNodes,
    ...contactNodes,
  ];
}

function buildEdges(contacts: Contact[]): Edge[] {
  return contacts.map(contact => {
    const score = contact.relationshipScore;
    // Width scales linearly with score: 1px at 0, 4px at 100
    const width = 1 + (score / 100) * 3;
    // Dash pattern encodes strength tier:
    //   green (70+): solid
    //   amber (40–69): long dashes  "10 5"
    //   red (<40): short dashes "4 5"
    const dashArray =
      contact.relationshipStrength === 'green' ? undefined :
      contact.relationshipStrength === 'amber' ? '10 5' : '4 5';
    return {
      id:     `you-${contact.id}`,
      source: 'you',
      target: contact.id,
      type:   'floating',
      data:   { color: strengthColor[contact.relationshipStrength], width, dashArray },
    };
  });
}

const nodeTypes = { contactNode: ContactNode, groupNode: GroupNode, youNode: YouNode };
const edgeTypes = { floating: FloatingEdge };

// ─── Component ────────────────────────────────────────────────────────────────

interface RelationshipGraphProps {
  contacts: Contact[];
  selectedId: string | null;
  onSelect: (contact: Contact) => void;
}

export function RelationshipGraph({ contacts, selectedId, onSelect }: RelationshipGraphProps) {
  const { data: contexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });

  const initialNodes = useMemo(
    () => contexts.length > 0 ? buildNodes(contacts, contexts, onSelect, selectedId) : [],
    [contexts],  // eslint-disable-line react-hooks/exhaustive-deps
  );
  const initialEdges = useMemo(
    () => contexts.length > 0 ? buildEdges(contacts) : [],
    [contexts],  // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Reset graph when contacts or contexts load/change
  useEffect(() => {
    if (contexts.length === 0) return;
    setNodes(buildNodes(contacts, contexts, onSelect, selectedId));
    setEdges(buildEdges(contacts));
  }, [contacts, contexts]);  // eslint-disable-line react-hooks/exhaustive-deps

  // Update selection state without resetting positions
  useEffect(() => {
    setNodes(prev => prev.map(n => {
      if (n.type !== 'contactNode') return n;
      const contact = (n.data as ContactNodeData).contact;
      return { ...n, data: { ...n.data, isSelected: contact.id === selectedId, onSelect } };
    }));
  }, [selectedId, onSelect]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (contexts.length === 0) {
    return (
      <div className="flex items-center justify-center w-full h-full text-sm border text-stone-400 rounded-xl border-stone-200">
        Loading...
      </div>
    );
  }

  return (
    <>
      <div className="w-full h-full overflow-hidden border rounded-xl border-stone-200">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          nodesConnectable={false}
          connectOnClick={false}
          minZoom={0.3}
          maxZoom={2.5}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#E5E7EB" />
          <Controls
            showInteractive={false}
            className="!bottom-4 !left-4 !top-auto !shadow-sm !border !border-stone-200 !rounded-lg overflow-hidden"
          />
          <MiniMap
            nodeColor={n => {
              if (n.type === 'youNode')     return '#EA580C';
              if (n.type === 'groupNode')   return '#F3F4F6';
              if (n.type === 'contactNode') return strengthColor[(n.data as ContactNodeData).contact.relationshipStrength];
              return '#E5E7EB';
            }}
            pannable zoomable
            className="!bottom-4 !right-4 !top-auto !shadow-sm !border !border-stone-200 !rounded-lg overflow-hidden"
          />
        </ReactFlow>
      </div>
    </>
  );
}
