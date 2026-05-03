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
  type Simulation,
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
const DEFAULT_ZOOM = 0.88;
const CONTEXT_RING_X = 250;
const CONTEXT_RING_Y = 220;
const CLUSTER_BASE_RADIUS = 96;
const CLUSTER_RING_STEP = 46;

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
  homeX?: number;
  homeY?: number;
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  color: string;
  width: number;
  dashArray?: string;
  linkOpacity?: number;
  internal?: boolean;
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

function linkStyle(contact: Contact) {
  const score = contact.relationshipScore;
  const strengthMultiplier = contact.relationshipStrength === 'green'
    ? 1
    : contact.relationshipStrength === 'amber'
      ? 0.82
      : 0.66;
  const width = 1.4 + (score / 100) * 5.0 * strengthMultiplier;
  const linkOpacity = 0.12 + (score / 100) * 0.76;
  return {
    color: strengthColor[contact.relationshipStrength],
    width,
    linkOpacity,
  };
}

function groupAngle(index: number, total: number) {
  return (2 * Math.PI * index / Math.max(total, 1)) - Math.PI / 2;
}

function buildGraph(contacts: Contact[], contexts: JobContextSetting[]) {
  const knownContexts = contexts.filter(ctx => contacts.some(c => c.jobContext === ctx.slug));
  const contextList = knownContexts.length > 0 ? knownContexts : contexts;
  const contextTargets = new Map(contextList.map((ctx, index) => {
    const angle = groupAngle(index, contextList.length);
    return [ctx.slug, {
      x: CENTER.x + Math.cos(angle) * CONTEXT_RING_X,
      y: CENTER.y + Math.sin(angle) * CONTEXT_RING_Y,
      angle,
      color: ctx.colorHex || DEFAULT_GROUP_COLOUR,
    }];
  }));
  const contactsByContext = new Map<string, Contact[]>();

  contacts.forEach(contact => {
    const group = contactsByContext.get(contact.jobContext) ?? [];
    group.push(contact);
    contactsByContext.set(contact.jobContext, group);
  });

  const nodes: GraphNode[] = [
    {
      id: 'you',
      kind: 'you',
      label: 'You',
      color: '#EA580C',
      x: CENTER.x,
      y: CENTER.y,
      homeX: CENTER.x,
      homeY: CENTER.y,
    },
  ];

  contextList.forEach((ctx, index) => {
    const target = contextTargets.get(ctx.slug);
    nodes.push({
      id: `context-${ctx.slug}`,
      kind: 'context',
      label: ctx.name,
      color: ctx.colorHex || DEFAULT_GROUP_COLOUR,
      contextSlug: ctx.slug,
      x: target?.x ?? CENTER.x,
      y: target?.y ?? CENTER.y,
      homeX: target?.x ?? CENTER.x,
      homeY: target?.y ?? CENTER.y,
    });
  });

  contextList.forEach(ctx => {
    const group = (contactsByContext.get(ctx.slug) ?? []).slice().sort((left, right) => right.relationshipScore - left.relationshipScore);
    const target = contextTargets.get(ctx.slug);
    const baseAngle = target?.angle ?? -Math.PI / 2;

    group.forEach((contact, index) => {
      const ring = Math.floor(index / 4);
      const slot = index % 4;
      const slotCount = Math.min(group.length - ring * 4, 4);
      const spread = Math.max(0.9, 0.48 * slotCount);
      const localAngle = baseAngle + ((slot - (slotCount - 1) / 2) * spread);
      const radius = CLUSTER_BASE_RADIUS + ring * CLUSTER_RING_STEP;
      const homeX = (target?.x ?? CENTER.x) + Math.cos(localAngle) * radius;
      const homeY = (target?.y ?? CENTER.y) + Math.sin(localAngle) * radius;

      nodes.push({
        id: contact.id,
        kind: 'contact',
        label: contact.name,
        color: contextTargets.get(ctx.slug)?.color ?? DEFAULT_GROUP_COLOUR,
        contact,
        contextSlug: contact.jobContext,
        x: homeX,
        y: homeY,
        homeX,
        homeY,
      });
    });
  });

  const links: GraphLink[] = [];
  contacts.forEach(contact => {
    const style = linkStyle(contact);
    links.push({
      id: `you-${contact.id}`,
      source: 'you',
      target: contact.id,
      color: style.color,
      width: style.width,
      linkOpacity: style.linkOpacity,
    });
    if (contextList.some(ctx => ctx.slug === contact.jobContext)) {
      links.push({
        id: `context-${contact.jobContext}-${contact.id}`,
        source: `context-${contact.jobContext}`,
        target: contact.id,
        color: '#D6D3D1',
        width: 1,
        internal: true,
      });
    }
  });

  return { nodes: nodes.map(n => ({ ...n })), links };
}

function firstName(contact: Contact) {
  return contact.name.trim().split(' ')[0];
}

function truncateLabel(label: string, max = 18) {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function contextClassName(color: string) {
  const lower = color.toLowerCase();
  if (lower === '#e8540d' || lower === '#ea580c') return 'canonical';
  if (lower === '#5a8a6e') return 'precision';
  return 'personal';
}

function finiteCoordinate(value: number | null | undefined, fallback: number) {
  return Number.isFinite(value) ? value as number : fallback;
}

export function resolveGraphLinkPoints(link: GraphLink, nodeById: Map<string, GraphNode>) {
  function resolveEndpoint(value: string | GraphNode) {
    if (typeof value === 'string') return nodeById.get(value) ?? null;
    return nodeById.get(value.id) ?? value;
  }

  const source = resolveEndpoint(link.source);
  const target = resolveEndpoint(link.target);

  if (!source || !target) {
    return null;
  }

  return {
    sourceX: finiteCoordinate(source.x, CENTER.x),
    sourceY: finiteCoordinate(source.y, CENTER.y),
    targetX: finiteCoordinate(target.x, CENTER.x),
    targetY: finiteCoordinate(target.y, CENTER.y),
  };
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
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, k: DEFAULT_ZOOM });
  const dragRef = useRef<DragState | null>(null);
  const simulationRef = useRef<Simulation<GraphNode, GraphLink> | null>(null);
  const nodesRef = useRef<GraphNode[]>(graph.nodes);

  useEffect(() => {
    const simNodes = graph.nodes.map(node => ({ ...node }));
    const simLinks = graph.links.map(link => ({ ...link }));
    const simulation = forceSimulation<GraphNode>(simNodes)
      .force('link', forceLink<GraphNode, GraphLink>(simLinks).id(d => d.id).distance(link => {
        const sourceId = typeof link.source === 'string' ? link.source : link.source.id;
        const targetId = typeof link.target === 'string' ? link.target : link.target.id;
        return sourceId.startsWith('context-') || targetId.startsWith('context-') ? 96 : 182;
      }).strength(link => {
        const sourceId = typeof link.source === 'string' ? link.source : link.source.id;
        return sourceId.startsWith('context-') ? 0.52 : 0.14;
      }))
      .force('charge', forceManyBody<GraphNode>().strength(node => {
        if (node.kind === 'you') return -1500;
        if (node.kind === 'context') return -920;
        return -280;
      }))
      .force('collide', forceCollide<GraphNode>().radius(node => {
        if (node.kind === 'context') return 86;
        if (node.kind === 'you') return 74;
        return 58;
      }).strength(1))
      .force('center', forceCenter(CENTER.x, CENTER.y))
      .force('x', forceX<GraphNode>(node => node.homeX ?? CENTER.x).strength(node => {
        if (node.kind === 'contact') return 0.22;
        return 0.32;
      }))
      .force('y', forceY<GraphNode>(node => node.homeY ?? CENTER.y).strength(node => {
        if (node.kind === 'contact') return 0.22;
        return 0.32;
      }));

    nodesRef.current = simNodes;
    simulationRef.current = simulation;
    setNodes(simNodes.map(node => ({ ...node })));
    setTransform({ x: 0, y: 0, k: DEFAULT_ZOOM });

    simulation.on('tick', () => {
      setNodes(simNodes.map(node => ({ ...node })));
    });

    simulation.alpha(0.85).restart();

    return () => {
      simulation.stop();
      simulationRef.current = null;
    };
  }, [graph]);

  const nodeById = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);

  function toGraphPoint(clientX: number, clientY: number, svg: SVGSVGElement) {
    const rect = svg.getBoundingClientRect();
    const scaleX = rect.width > 0 ? WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? HEIGHT / rect.height : 1;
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
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const point = toGraphPoint(event.clientX, event.clientY, svg);
    const liveNode = nodesRef.current.find(candidate => candidate.id === node.id);
    if (!liveNode) return;
    svg.setPointerCapture(event.pointerId);
    dragRef.current = {
      nodeId: node.id,
      origin: { x: point.x - (liveNode.x ?? 0), y: point.y - (liveNode.y ?? 0) },
    };
    liveNode.fx = liveNode.x;
    liveNode.fy = liveNode.y;
    simulationRef.current?.alphaTarget(0.28).restart();
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.nodeId) {
      const point = toGraphPoint(event.clientX, event.clientY, event.currentTarget);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      const liveNode = nodesRef.current.find(node => node.id === drag.nodeId);
      if (!liveNode) return;
      const nextX = point.x - drag.origin.x;
      const nextY = point.y - drag.origin.y;
      liveNode.fx = nextX;
      liveNode.fy = nextY;
      liveNode.homeX = nextX;
      liveNode.homeY = nextY;
      setNodes(nodesRef.current.map(node => ({ ...node })));
      simulationRef.current?.alphaTarget(0.28).restart();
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
    if (dragRef.current?.nodeId) {
      const liveNode = nodesRef.current.find(node => node.id === dragRef.current?.nodeId);
      if (liveNode) {
        liveNode.fx = finiteCoordinate(liveNode.fx, liveNode.x ?? CENTER.x);
        liveNode.fy = finiteCoordinate(liveNode.fy, liveNode.y ?? CENTER.y);
        liveNode.homeX = liveNode.fx;
        liveNode.homeY = liveNode.fy;
      }
      simulationRef.current?.alphaTarget(0).restart();
    }
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (contexts.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center card-frost text-sm text-mute">
        Loading...
      </div>
    );
  }

  if (contacts.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center card-frost text-sm text-mute">
        No people yet.
      </div>
    );
  }

  return (
    <div className="card-frost relative h-full w-full overflow-hidden bg-gradient-to-b from-cream to-mist/80">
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
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(42,36,64,.045)" strokeWidth="1" />
          </pattern>
          <filter id="relationship-node-shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2A2440" floodOpacity=".16" />
          </filter>
        </defs>
        <rect width={WIDTH} height={HEIGHT} fill="url(#relationship-grid)" />
        <rect width={WIDTH} height={HEIGHT} fill="rgba(255,255,255,.16)" />
        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
          {graph.links
            .filter(link => !link.internal)
            .map(link => {
              const points = resolveGraphLinkPoints(link, nodeById);
              if (!points) return null;
              return (
                <line
                  key={link.id}
                  data-testid="relationship-edge"
                  x1={points.sourceX}
                  y1={points.sourceY}
                  x2={points.targetX}
                  y2={points.targetY}
                  stroke={link.color}
                  strokeWidth={link.width}
                  strokeLinecap="round"
                  opacity={link.linkOpacity ?? 0.45}
                />
              );
            })}

          {nodes.map(node => {
            const x = node.x ?? CENTER.x;
            const y = node.y ?? CENTER.y;
            const selected = node.contact?.id === selectedId;
            if (node.kind === 'context') {
              const tone = contextClassName(node.color);
              return (
                <g
                  key={node.id}
                  transform={`translate(${x} ${y})`}
                  data-testid="relationship-context-node"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={event => startNodeDrag(event, node)}
                >
                  <circle r="38" fill="transparent" />
                  <circle r="15" fill={`${node.color}1F`} stroke={node.color} strokeWidth="1.4" opacity="0.65" />
                  <text
                    textAnchor="middle"
                    y="36"
                    style={{
                      fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                      fontSize: '10px',
                      fontWeight: 600,
                      letterSpacing: '0.15em',
                      textTransform: 'uppercase',
                      fill: node.color,
                      opacity: tone === 'personal' ? 0.72 : 0.82,
                      userSelect: 'none',
                    }}
                  >
                    {truncateLabel(node.label.replace(/_/g, ' '), 14)}
                  </text>
                </g>
              );
            }

            if (node.kind === 'you') {
              return (
                <g
                  key={node.id}
                  transform={`translate(${x} ${y})`}
                  data-testid="relationship-you-node"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={event => startNodeDrag(event, node)}
                >
                  <circle r="36" fill="#EA580C" filter="url(#relationship-node-shadow)" />
                  <text
                    textAnchor="middle"
                    y="5"
                    style={{
                      fill: '#fff',
                      fontFamily: 'Fraunces, ui-serif',
                      fontSize: '14px',
                      fontWeight: 600,
                      fontVariationSettings: '"opsz" 144, "SOFT" 80',
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                  >
                    You
                  </text>
                </g>
              );
            }

            const contact = node.contact!;
            const name = firstName(contact);
            return (
              <g
                key={node.id}
                transform={`translate(${x} ${y})`}
                className="cursor-grab active:cursor-grabbing"
                data-testid="relationship-contact-node"
                onPointerDown={event => startNodeDrag(event, node)}
                onClick={event => {
                  event.stopPropagation();
                  onSelect(contact);
                }}
              >
                <circle
                  r={14}
                  fill={node.color}
                  stroke={selected ? '#1c1917' : 'white'}
                  strokeWidth={selected ? 2.5 : 1.5}
                  opacity={0.88}
                  filter="url(#relationship-node-shadow)"
                />
                {contact.hasOverdueFollowUp && <circle cx="9" cy="-9" r="3.5" fill="#D97706" stroke="white" strokeWidth="1" />}
                <text
                  textAnchor="middle"
                  y="30"
                  style={{
                    fontFamily: 'Geist, ui-sans-serif',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    fill: '#3D3656',
                    userSelect: 'none',
                    pointerEvents: 'none',
                  }}
                >
                  {name}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-xl border border-ink/10 bg-white/80 px-3 py-2 text-[11px] text-ink-2 shadow-sm backdrop-blur sm:right-auto sm:max-w-[520px]">
        Scroll to zoom. Drag canvas to pan. Drag any node to move it and push the graph into a clearer layout.
      </div>
    </div>
  );
}
