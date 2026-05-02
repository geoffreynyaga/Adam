import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';

import { Contact, JobContextSetting, RelationshipStrength } from '@/types';
import { getJobContexts } from '@/api/contexts.api';

const WIDTH = 900;
const HEIGHT = 620;
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 };
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.4;

const strengthColor: Record<RelationshipStrength, string> = {
  green: '#16A34A',
  amber: '#D97706',
  red: '#DC2626',
};

const DEFAULT_GROUP_COLOUR = '#6B7280';

type GraphNodeKind = 'you' | 'context' | 'contact';

interface GraphNode extends SimulationNodeDatum {
  id: string;
  kind: GraphNodeKind;
  label: string;
  color: string;
  contact?: Contact;
  contextSlug?: string;
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  color: string;
  width: number;
  dashArray?: string;
}

interface Transform {
  x: number;
  y: number;
  k: number;
}

interface DragState {
  nodeId?: string;
  panStart?: { x: number; y: number };
  origin: { x: number; y: number };
}

const EMPTY_GRAPH: { nodes: GraphNode[]; links: GraphLink[] } = { nodes: [], links: [] };

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const full = normalized.length === 3
    ? normalized.split('').map(c => c + c).join('')
    : normalized.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function linkStyle(contact: Contact) {
  const score = contact.relationshipScore;
  return {
    color: strengthColor[contact.relationshipStrength],
    width: 1 + (score / 100) * 3,
    dashArray:
      contact.relationshipStrength === 'green'
        ? undefined
        : contact.relationshipStrength === 'amber'
          ? '10 6'
          : '4 6',
  };
}

function groupAngle(index: number, total: number) {
  return (2 * Math.PI * index / Math.max(total, 1)) - Math.PI / 2;
}

function buildGraph(contacts: Contact[], contexts: JobContextSetting[]) {
  const knownContexts = contexts.filter(ctx => contacts.some(c => c.jobContext === ctx.slug));
  const contextList = knownContexts.length > 0 ? knownContexts : contexts;

  const nodes: GraphNode[] = [
    {
      id: 'you',
      kind: 'you',
      label: 'You',
      color: '#EA580C',
      x: CENTER.x,
      y: CENTER.y,
      fx: CENTER.x,
      fy: CENTER.y,
    },
  ];

  contextList.forEach((ctx, index) => {
    const angle = groupAngle(index, contextList.length);
    nodes.push({
      id: `context-${ctx.slug}`,
      kind: 'context',
      label: ctx.name,
      color: ctx.colorHex || DEFAULT_GROUP_COLOUR,
      contextSlug: ctx.slug,
      x: CENTER.x + Math.cos(angle) * 245,
      y: CENTER.y + Math.sin(angle) * 185,
    });
  });

  contacts.forEach((contact, index) => {
    const ctxIndex = Math.max(contextList.findIndex(ctx => ctx.slug === contact.jobContext), 0);
    const angle = groupAngle(ctxIndex, Math.max(contextList.length, 1)) + ((index % 5) - 2) * 0.12;
    const radius = 260 + (index % 4) * 28;
    nodes.push({
      id: contact.id,
      kind: 'contact',
      label: contact.name,
      color: strengthColor[contact.relationshipStrength],
      contact,
      contextSlug: contact.jobContext,
      x: CENTER.x + Math.cos(angle) * radius,
      y: CENTER.y + Math.sin(angle) * radius,
    });
  });

  const links: GraphLink[] = [];
  contacts.forEach(contact => {
    const style = linkStyle(contact);
    links.push({
      id: `you-${contact.id}`,
      source: 'you',
      target: contact.id,
      ...style,
    });
    if (contextList.some(ctx => ctx.slug === contact.jobContext)) {
      links.push({
        id: `context-${contact.jobContext}-${contact.id}`,
        source: `context-${contact.jobContext}`,
        target: contact.id,
        color: contact.orgColour ?? '#D6D3D1',
        width: 1,
        dashArray: '2 5',
      });
    }
  });

  const contextTargets = new Map(contextList.map((ctx, index) => {
    const angle = groupAngle(index, contextList.length);
    return [ctx.slug, {
      x: CENTER.x + Math.cos(angle) * 250,
      y: CENTER.y + Math.sin(angle) * 190,
    }];
  }));

  const simulation = forceSimulation<GraphNode>(nodes)
    .force('link', forceLink<GraphNode, GraphLink>(links).id(d => d.id).distance(link => {
      const target = typeof link.target === 'string' ? link.target : link.target.id;
      return target.startsWith('context-') ? 140 : 125;
    }).strength(0.32))
    .force('charge', forceManyBody<GraphNode>().strength(d => d.kind === 'you' ? -500 : -170))
    .force('collide', forceCollide<GraphNode>().radius(d => d.kind === 'context' ? 62 : d.kind === 'you' ? 54 : 44).strength(0.85))
    .force('center', forceCenter(CENTER.x, CENTER.y))
    .force('x', forceX<GraphNode>(d => {
      if (d.kind === 'you') return CENTER.x;
      if (d.kind === 'context') return d.x ?? CENTER.x;
      return contextTargets.get(d.contextSlug ?? '')?.x ?? CENTER.x;
    }).strength(d => d.kind === 'contact' ? 0.09 : 0.2))
    .force('y', forceY<GraphNode>(d => {
      if (d.kind === 'you') return CENTER.y;
      if (d.kind === 'context') return d.y ?? CENTER.y;
      return contextTargets.get(d.contextSlug ?? '')?.y ?? CENTER.y;
    }).strength(d => d.kind === 'contact' ? 0.09 : 0.2))
    .stop();

  for (let i = 0; i < 180; i += 1) simulation.tick();
  simulation.stop();

  return { nodes: nodes.map(n => ({ ...n })), links };
}

function nodeRadius(node: GraphNode) {
  if (node.kind === 'you') return 28;
  if (node.kind === 'context') return 38;
  return 24;
}

function initials(contact: Contact) {
  return contact.initials || contact.name.trim().split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

function truncateLabel(label: string, max = 18) {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function asNode(value: string | GraphNode): GraphNode | null {
  return typeof value === 'string' ? null : value;
}

interface RelationshipGraphProps {
  contacts: Contact[];
  selectedId: string | null;
  onSelect: (contact: Contact) => void;
}

export function RelationshipGraph({ contacts, selectedId, onSelect }: RelationshipGraphProps) {
  const { data: contexts = [] } = useQuery({ queryKey: ['job-contexts'], queryFn: getJobContexts });
  const graph = useMemo(
    () => contexts.length > 0 ? buildGraph(contacts, contexts) : EMPTY_GRAPH,
    [contacts, contexts],
  );
  const [nodes, setNodes] = useState<GraphNode[]>(graph.nodes);
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, k: 1 });
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    setNodes(graph.nodes);
    setTransform({ x: 0, y: 0, k: 1 });
  }, [graph]);

  const nodeById = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);

  function toGraphPoint(clientX: number, clientY: number, svg: SVGSVGElement) {
    const rect = svg.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return {
      x: ((clientX - rect.left) * scaleX - transform.x) / transform.k,
      y: ((clientY - rect.top) * scaleY - transform.y) / transform.k,
    };
  }

  function handleWheel(event: React.WheelEvent<SVGSVGElement>) {
    event.preventDefault();
    const direction = event.deltaY > 0 ? -1 : 1;
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, transform.k + direction * 0.12));
    setTransform(prev => ({ ...prev, k: nextZoom }));
  }

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      panStart: { x: event.clientX, y: event.clientY },
      origin: { x: transform.x, y: transform.y },
    };
  }

  function startNodeDrag(event: React.PointerEvent<SVGGElement>, node: GraphNode) {
    event.stopPropagation();
    if (node.kind === 'you') return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const point = toGraphPoint(event.clientX, event.clientY, svg);
    svg.setPointerCapture(event.pointerId);
    dragRef.current = {
      nodeId: node.id,
      origin: { x: point.x - (node.x ?? 0), y: point.y - (node.y ?? 0) },
    };
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.nodeId) {
      const point = toGraphPoint(event.clientX, event.clientY, event.currentTarget);
      setNodes(prev => prev.map(node => node.id === drag.nodeId
        ? { ...node, x: point.x - drag.origin.x, y: point.y - drag.origin.y }
        : node));
      return;
    }

    if (drag.panStart) {
      const rect = event.currentTarget.getBoundingClientRect();
      const scaleX = WIDTH / rect.width;
      const scaleY = HEIGHT / rect.height;
      setTransform(prev => ({
        ...prev,
        x: drag.origin.x + (event.clientX - drag.panStart!.x) * scaleX,
        y: drag.origin.y + (event.clientY - drag.panStart!.y) * scaleY,
      }));
    }
  }

  function endDrag(event: React.PointerEvent<SVGSVGElement>) {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (contexts.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-stone-200 text-sm text-stone-400">
        Loading...
      </div>
    );
  }

  if (contacts.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-stone-200 bg-white text-sm text-stone-400">
        No people yet.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-stone-200 bg-white">
      <svg
        role="img"
        aria-label="Relationship mind map"
        data-testid="relationship-graph"
        className="h-full w-full touch-none select-none"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <defs>
          <pattern id="relationship-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#E7E5E4" />
          </pattern>
        </defs>
        <rect width={WIDTH} height={HEIGHT} fill="url(#relationship-grid)" />
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
          {graph.links.map(link => {
            const source = asNode(link.source) ?? nodeById.get(String(link.source));
            const target = asNode(link.target) ?? nodeById.get(String(link.target));
            if (!source || !target) return null;
            return (
              <line
                key={link.id}
                data-testid="relationship-edge"
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                stroke={link.color}
                strokeWidth={link.width}
                strokeDasharray={link.dashArray}
                strokeLinecap="round"
                opacity={link.id.startsWith('context-') ? 0.32 : 0.62}
              />
            );
          })}

          {nodes.map(node => {
            const x = node.x ?? CENTER.x;
            const y = node.y ?? CENTER.y;
            const selected = node.contact?.id === selectedId;
            if (node.kind === 'context') {
              return (
                <g key={node.id} transform={`translate(${x} ${y})`} data-testid="relationship-context-node">
                  <circle r="38" fill={hexToRgba(node.color, 0.08)} stroke={node.color} strokeWidth="1.5" strokeDasharray="5 5" />
                  <text textAnchor="middle" y="4" className="fill-stone-600 text-[10px] font-black uppercase tracking-widest">
                    {truncateLabel(node.label.replace(/_/g, ' '), 14)}
                  </text>
                </g>
              );
            }

            if (node.kind === 'you') {
              return (
                <g key={node.id} transform={`translate(${x} ${y})`} data-testid="relationship-you-node">
                  <circle r="30" fill="#EA580C" className="drop-shadow-sm" />
                  <text textAnchor="middle" y="4" className="fill-white text-xs font-black">
                    You
                  </text>
                </g>
              );
            }

            const contact = node.contact!;
            return (
              <g
                key={node.id}
                transform={`translate(${x} ${y})`}
                className="cursor-pointer"
                data-testid="relationship-contact-node"
                onPointerDown={event => startNodeDrag(event, node)}
                onClick={event => {
                  event.stopPropagation();
                  onSelect(contact);
                }}
              >
                <circle
                  r={nodeRadius(node)}
                  fill="white"
                  stroke={selected ? '#292524' : node.color}
                  strokeWidth={selected ? 3 : 2}
                  className="drop-shadow-sm transition-all"
                />
                <circle r="18" fill={hexToRgba(node.color, 0.16)} />
                <text textAnchor="middle" y="4" className="fill-stone-900 text-[11px] font-black">
                  {initials(contact)}
                </text>
                {contact.hasOverdueFollowUp && <circle cx="18" cy="-18" r="4" fill="#D97706" />}
                <text textAnchor="middle" y="42" className="fill-stone-700 text-[10px] font-semibold">
                  {truncateLabel(contact.name, 18)}
                </text>
                <rect x="-24" y="52" width="48" height="4" rx="2" fill="#E7E5E4" />
                <rect
                  x="-24"
                  y="52"
                  width={Math.max(2, (contact.relationshipScore / 100) * 48)}
                  height="4"
                  rx="2"
                  fill={node.color}
                />
              </g>
            );
          })}
        </g>
      </svg>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-stone-200 bg-white/85 px-3 py-2 text-[11px] text-stone-500 shadow-sm backdrop-blur">
        Scroll to zoom. Drag canvas to pan. Drag a node to move it.
      </div>
    </div>
  );
}
