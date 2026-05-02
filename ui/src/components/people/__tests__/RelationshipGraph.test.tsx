import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { RelationshipGraph } from '../RelationshipGraph';
import type { Contact } from '@/types';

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
    forceSimulation: jest.fn(() => ({
      force: jest.fn().mockReturnThis(),
      stop: jest.fn().mockReturnThis(),
      tick: jest.fn().mockReturnThis(),
    })),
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
});
