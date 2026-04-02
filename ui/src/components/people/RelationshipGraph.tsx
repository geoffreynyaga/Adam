import '@xyflow/react/dist/style.css';
import React from 'react';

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
  useNodesState,
  useEdgesState,
  useInternalNode,
  BackgroundVariant,
  InternalNode,
} from '@xyflow/react';

import { Contact, JobContext, RelationshipStrength } from '@/types';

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
  dashed: boolean;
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

  const { color, width, dashed } = data as FloatingEdgeData;

  return (
    <BaseEdge
      id={id}
      path={path}
      style={{
        stroke:          color,
        strokeWidth:     width,
        strokeOpacity:   0.6,
        strokeDasharray: dashed ? '6 4' : undefined,
        animation:       dashed ? 'dashmove 1.2s linear infinite' : undefined,
      }}
    />
  );
}

// ─── Score ring ───────────────────────────────────────────────────────────────

function ScoreRing({ score, strength }: { score: number; strength: RelationshipStrength }) {
  const size = 40;
  const r    = 17;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E5E7EB" strokeWidth="2.5" />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={strengthColor[strength]} strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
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
        <div className="relative flex justify-center mb-2" style={{ height: 40 }}>
          <div className="relative" style={{ width: 40, height: 40 }}>
            <ScoreRing score={contact.relationshipScore} strength={contact.relationshipStrength} />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-6 h-6 rounded-full bg-stone-200 text-stone-600 text-[10px] font-bold flex items-center justify-center">
                {contact.initials}
              </div>
            </div>
          </div>
          {contact.hasOverdueFollowUp && (
            <span className="absolute top-0 right-4 w-2 h-2 bg-[#D97706] rounded-full border border-white" />
          )}
        </div>
        <p className="text-[11px] font-semibold text-stone-900 text-center leading-tight truncate"
           style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          {contact.name.split(' ')[0]}
        </p>
        <p className="text-[10px] text-stone-400 text-center truncate">{contact.org}</p>
      </div>
    </>
  );
}

// ─── Custom node: Group ───────────────────────────────────────────────────────

const groupColors: Record<JobContext, { border: string; bg: string; text: string }> = {
  canonical:        { border: '#BFDBFE', bg: 'rgba(239,246,255,0.6)',  text: '#3B82F6' },
  precision_drones: { border: '#BBF7D0', bg: 'rgba(240,253,244,0.6)',  text: '#16A34A' },
  personal:         { border: '#E9D5FF', bg: 'rgba(250,245,255,0.6)',  text: '#9333EA' },
};

function GroupNode({ data, id }: NodeProps) {
  const { label } = data as { label: string };
  const context   = id.replace('group-', '') as JobContext;
  const c         = groupColors[context] ?? { border: '#E5E7EB', bg: 'rgba(249,250,251,0.6)', text: '#6B7280' };
  return (
    <div className="w-full h-full rounded-2xl relative"
         style={{ border: `1.5px dashed ${c.border}`, background: c.bg }}>
      <p className="absolute top-3 left-4 text-[9px] font-black uppercase tracking-widest"
         style={{ fontFamily: 'Syne, ui-sans-serif', color: c.text }}>
        {label}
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
        <span className="text-white text-xs font-black" style={{ fontFamily: 'Syne, ui-sans-serif' }}>
          You
        </span>
      </div>
    </>
  );
}

// ─── Node / edge builders ─────────────────────────────────────────────────────

const jobContextGroup: Record<JobContext, string> = {
  canonical:        'group-canonical',
  precision_drones: 'group-drones',
  personal:         'group-personal',
};

const inGroupPos: Record<string, { x: number; y: number }> = {
  c2: { x: 18,  y: 55  },  // Morgan   — canonical left
  c4: { x: 165, y: 55  },  // Riley    — canonical right
  c1: { x: 18,  y: 55  },  // Jordan   — drones top-left
  c3: { x: 163, y: 55  },  // Sam      — drones top-right
  c6: { x: 90,  y: 165 },  // Dana     — drones bottom-centre
  c5: { x: 33,  y: 50  },  // Casey    — personal
};

function buildNodes(contacts: Contact[], onSelect: (c: Contact) => void, selectedId: string | null): Node[] {
  return [
    // Groups
    { id: 'group-canonical', type: 'groupNode', position: { x: 30,  y: 30  }, data: { label: 'Job A'     }, style: { width: 295, height: 190 }, selectable: false, zIndex: 0 },
    { id: 'group-drones',    type: 'groupNode', position: { x: 595, y: 30  }, data: { label: 'Job B'     }, style: { width: 280, height: 270 }, selectable: false, zIndex: 0 },
    { id: 'group-personal',  type: 'groupNode', position: { x: 310, y: 455 }, data: { label: 'Personal'  }, style: { width: 170, height: 140 }, selectable: false, zIndex: 0 },
    // You
    { id: 'you', type: 'youNode', position: { x: 390, y: 270 }, data: {}, selectable: false, zIndex: 10 },
    // Contacts
    ...contacts.map(contact => ({
      id:       contact.id,
      type:     'contactNode',
      parentId: jobContextGroup[contact.jobContext],
      extent:   'parent' as const,
      position: inGroupPos[contact.id] ?? { x: 20, y: 60 },
      data:     { contact, isSelected: contact.id === selectedId, onSelect },
      zIndex:   5,
      selectable: false,
    })),
  ];
}

function buildEdges(contacts: Contact[]): Edge[] {
  return contacts.map(contact => ({
    id:     `you-${contact.id}`,
    source: 'you',
    target: contact.id,
    type:   'floating',
    data: {
      color:  strengthColor[contact.relationshipStrength],
      width:  Math.max(1.5, (contact.relationshipScore / 100) * 4),
      dashed: contact.hasOverdueFollowUp,
    },
  }));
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
  const [nodes, , onNodesChange] = useNodesState(buildNodes(contacts, onSelect, selectedId));
  const [edges, , onEdgesChange] = useEdgesState(buildEdges(contacts));

  const nodesWithSelection = nodes.map(n => {
    if (n.type !== 'contactNode') return n;
    const contact = (n.data as ContactNodeData).contact;
    return { ...n, data: { ...n.data, isSelected: contact.id === selectedId, onSelect } };
  });

  return (
    <>
      {/* Dashed-line march animation for overdue contacts */}
      <style>{`@keyframes dashmove { to { stroke-dashoffset: -20; } }`}</style>

      <div className="w-full h-full rounded-xl overflow-hidden border border-stone-200">
        <ReactFlow
          nodes={nodesWithSelection}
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
