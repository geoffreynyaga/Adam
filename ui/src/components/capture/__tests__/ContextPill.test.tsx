import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ContextPill } from '../ContextPill';

describe('ContextPill', () => {
  it('renders label text', () => {
    render(<ContextPill label="Work" color="#D83A2E" selected={false} onClick={() => {}} />);
    expect(screen.getByText('Work')).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = jest.fn();
    render(<ContextPill label="Work" color="#D83A2E" selected={false} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('has text-white class when selected', () => {
    render(<ContextPill label="Work" color="#D83A2E" selected={true} onClick={() => {}} />);
    expect(screen.getByRole('button').className).toContain('text-white');
  });

  it('has stone background class when not selected', () => {
    render(<ContextPill label="Work" color="#D83A2E" selected={false} onClick={() => {}} />);
    expect(screen.getByRole('button').className).toContain('bg-stone-100');
  });

  it('applies color as inline background when selected', () => {
    render(<ContextPill label="Work" color="#D83A2E" selected={true} onClick={() => {}} />);
    expect(screen.getByRole('button').style.background).toBeTruthy();
  });

  it('has no inline background when not selected', () => {
    render(<ContextPill label="Work" color="#D83A2E" selected={false} onClick={() => {}} />);
    expect(screen.getByRole('button').style.background).toBeFalsy();
  });
});
