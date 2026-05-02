import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RelationshipGraph, resolveGraphLinkPoints } from '../RelationshipGraph';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Contact } from '@/types';
import React from 'react';

jest.mock('@/api/contexts.api', () => ({
  getJobContexts: jest.fn(async () => [
    { id: 1, name: 'Work', slug: 'work', colorHex: '#EA580C' },
  ]),
}));

jest.mock('d3-force', () => {
  const chainable = () => {
    const fn: any = () => fn;
    fn.id = () => fn;
    fn.distance = () => fn;
    fn.strength = () => fn;
    fn.radius = () => fn;
    return fn;
  };

  return {
    forceCenter: jest.fn(() => chainable()),
    forceCollide: jest.fn(() => chainable()),
    forceLink: jest.fn(() => chainable()),
    forceManyBody: jest.fn(() => chainable()),
    forceX: jest.fn(() => chainable()),
    forceY: jest.fn(() => chainable()),
    forceSimulation: jest.fn(() => {
      const simulation = {
        alpha: jest.fn().mockReturnThis(),
        alphaTarget: jest.fn().mockReturnThis(),
        force: jest.fn().mockReturnThis(),
        on: jest.fn().mockReturnThis(),
        restart: jest.fn().mockReturnThis(),
        stop: jest.fn().mockReturnThis(),
        tick: jest.fn().mockReturnThis(),
      };

      return simulation;
    }),
  };
});

function renderGraph(contacts: Contact[], onSelect = jest.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <div style={{ width: 900, height: 620 }}>
        <RelationshipGraph contacts={contacts} selectedId={null} onSelect={onSelect} />
      </div>
    </QueryClientProvider>,
  );
  return { onSelect };
}

const baseContact: Contact = {
  id: 'c1',
  name: 'Ada Lovelace',
  initials: 'AL',
  org: 'Work',
  orgColour: '#EA580C',
  jobContext: 'work',
  relationshipScore: 82,
  relationshipStrength: 'green',
  lastContactDate: '2026-05-01',
  hasOverdueFollowUp: false,
  preferredChannels: [],
  interactionTimeline: [],
  effortLog: [],
  mapX: 50,
  mapY: 50,
};

describe('RelationshipGraph', () => {
  beforeEach(() => {
    Object.defineProperty(SVGSVGElement.prototype, 'setPointerCapture', {
      configurable: true,
      value: jest.fn(),
    });
    Object.defineProperty(SVGSVGElement.prototype, 'releasePointerCapture', {
      configurable: true,
      value: jest.fn(),
    });
    Object.defineProperty(SVGSVGElement.prototype, 'hasPointerCapture', {
      configurable: true,
      value: jest.fn(() => true),
    });
  });

  it('renders contacts and context nodes', async () => {
    renderGraph([baseContact]);

    expect(await screen.findByTestId('relationship-graph')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Work')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
  });

  it('renders relationship edges', async () => {
    renderGraph([baseContact]);

    await screen.findByText('Ada Lovelace');
    expect(screen.getAllByTestId('relationship-edge').length).toBeGreaterThanOrEqual(1);
  });

  it('calls onSelect when a contact node is clicked', async () => {
    const onSelect = jest.fn();
    renderGraph([baseContact], onSelect);

    fireEvent.click(await screen.findByText('Ada Lovelace'));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(baseContact));
  });

  it('prefers live node positions over stale link node objects', () => {
    const staleContactNode = { id: 'c1', kind: 'contact', label: 'Ada Lovelace', color: '#16A34A', x: 200, y: 100 } as any;
    const liveContactNode = { ...staleContactNode, x: 520, y: 260 };
    const youNode = { id: 'you', kind: 'you', label: 'You', color: '#EA580C', x: 450, y: 310 } as any;
    const nodeById = new Map([
      ['you', youNode],
      ['c1', liveContactNode],
    ]);

    const points = resolveGraphLinkPoints({
      id: 'you-c1',
      source: youNode,
      target: staleContactNode,
      color: '#16A34A',
      width: 4,
    }, nodeById);

    expect(points).toEqual({
      sourceX: 450,
      sourceY: 310,
      targetX: 520,
      targetY: 260,
    });
  });

  it('lets the central and context nodes start drag interactions', async () => {
    renderGraph([baseContact]);

    const svg = await screen.findByTestId('relationship-graph');
    jest.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      width: 900,
      height: 620,
      top: 0,
      left: 0,
      right: 900,
      bottom: 620,
      toJSON: () => undefined,
    });

    const youNode = screen.getByTestId('relationship-you-node');
    const contextNode = screen.getByTestId('relationship-context-node');

    fireEvent.pointerDown(youNode, { button: 0, clientX: 450, clientY: 310, pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 500, clientY: 330, pointerId: 2 });
    fireEvent.pointerUp(svg, { pointerId: 2 });

    fireEvent.pointerDown(contextNode, { button: 0, clientX: 450, clientY: 120, pointerId: 3 });
    fireEvent.pointerMove(svg, { clientX: 520, clientY: 140, pointerId: 3 });
    fireEvent.pointerUp(svg, { pointerId: 3 });

    expect(screen.getByTestId('relationship-you-node')).toBeInTheDocument();
    expect(screen.getByTestId('relationship-context-node')).toBeInTheDocument();
  });
});
