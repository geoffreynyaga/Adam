import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { CalendarGrid, type CalendarGridEvent } from '../CalendarGrid';

function localDate(year: number, month: number, day: number, hours: number, minutes = 0) {
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

function renderCalendarGrid(events: CalendarGridEvent[], onSelectEvent = jest.fn()) {
  const eventStyleGetter = jest.fn(() => ({
    style: {
      backgroundColor: '#D83A2E',
      border: 'none',
      borderRadius: '4px',
      color: '#fff',
      opacity: 1,
    },
  }));

  render(
    <div style={{ height: 800 }}>
      <CalendarGrid
        date={localDate(2026, 5, 2, 0)}
        events={events}
        eventStyleGetter={eventStyleGetter}
        onSelectEvent={onSelectEvent}
        scrollToTime={localDate(2026, 5, 2, 9)}
        view="day"
      />
    </div>,
  );

  return { eventStyleGetter, onSelectEvent };
}

describe('CalendarGrid', () => {
  it('positions an event using time-based top and height values', () => {
    renderCalendarGrid([
      {
        id: 1,
        title: 'Design review',
        start: localDate(2026, 5, 2, 9, 30),
        end: localDate(2026, 5, 2, 10, 45),
        kind: 'confirmed',
        resource: {} as any,
      },
    ]);

    const event = screen.getByTestId('calendar-event');

    expect(event).toHaveStyle({ top: '456px', height: '60px' });
    expect(event).toHaveTextContent('Design review');
    expect(event).toHaveTextContent('09:30 - 10:45');
  });

  it('calls onSelectEvent when an event is clicked', () => {
    const event = {
      id: 1,
      title: 'Design review',
      start: localDate(2026, 5, 2, 9, 30),
      end: localDate(2026, 5, 2, 10, 45),
      kind: 'confirmed' as const,
      resource: {} as any,
    };
    const { onSelectEvent } = renderCalendarGrid([event]);

    fireEvent.click(screen.getByTestId('calendar-event'));

    expect(onSelectEvent).toHaveBeenCalledWith(event);
  });

  it('renders a week header when week view is used', () => {
    const eventStyleGetter = jest.fn(() => ({
      style: {
        backgroundColor: '#D83A2E',
        border: 'none',
        borderRadius: '4px',
        color: '#fff',
        opacity: 1,
      },
    }));

    render(
      <CalendarGrid
        date={localDate(2026, 5, 6, 0)}
        events={[]}
        eventStyleGetter={eventStyleGetter}
        onSelectEvent={jest.fn()}
        scrollToTime={localDate(2026, 5, 6, 9)}
        view="week"
      />,
    );

    expect(screen.getByText('Sun')).toBeInTheDocument();
    expect(screen.getByText('Sat')).toBeInTheDocument();
  });
});
