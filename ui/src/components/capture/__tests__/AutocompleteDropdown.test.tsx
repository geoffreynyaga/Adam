import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AutocompleteDropdown } from '../AutocompleteDropdown';
import type { MentionOption, CommandOption } from '../captureHelpers';

jest.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className }: { children: React.ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mentions: MentionOption[] = [
  { id: '1', name: 'Alice Smith', handle: 'alice', initials: 'AS', org: 'Acme', jobContext: 'work' as any, color: '#EA580C' },
  { id: '2', name: 'Bob Jones', handle: 'bob', initials: 'BJ', org: 'Corp', jobContext: 'personal' as any, color: '#3B82F6' },
];

const commands: CommandOption[] = [
  { slug: 'groceries', label: 'Groceries', color: '#EA580C', contextSlug: 'personal' },
  { slug: 'transport', label: 'Transport', color: '#6366F1', contextSlug: 'work' },
];

describe('AutocompleteDropdown — mention type', () => {
  it('renders nothing when mention options are empty', () => {
    const { container } = render(
      <AutocompleteDropdown type="mention" options={[]} activeIndex={0} onSelect={() => {}} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders all mention options', () => {
    render(<AutocompleteDropdown type="mention" options={mentions} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
  });

  it('renders org name for mentions', () => {
    render(<AutocompleteDropdown type="mention" options={mentions} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('Acme')).toBeInTheDocument();
  });

  it('highlights the active mention', () => {
    render(<AutocompleteDropdown type="mention" options={mentions} activeIndex={1} onSelect={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[1].className.split(' ')).toContain('bg-stone-50');
    expect(buttons[0].className.split(' ')).not.toContain('bg-stone-50');
  });

  it('calls onSelect with the correct option on mousedown', () => {
    const onSelect = jest.fn();
    render(<AutocompleteDropdown type="mention" options={mentions} activeIndex={0} onSelect={onSelect} />);
    fireEvent.mouseDown(screen.getAllByRole('button')[0]);
    expect(onSelect).toHaveBeenCalledWith(mentions[0]);
  });

  it('renders mention initials', () => {
    render(<AutocompleteDropdown type="mention" options={mentions} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('AS')).toBeInTheDocument();
  });
});

describe('AutocompleteDropdown — command type', () => {
  it('shows default empty label when no commands', () => {
    render(<AutocompleteDropdown type="command" options={[]} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('No options available.')).toBeInTheDocument();
  });

  it('shows custom emptyCommandLabel', () => {
    render(
      <AutocompleteDropdown
        type="command"
        options={[]}
        activeIndex={0}
        onSelect={() => {}}
        emptyCommandLabel="No projects yet — create one in the admin."
      />
    );
    expect(screen.getByText('No projects yet — create one in the admin.')).toBeInTheDocument();
  });

  it('renders command slugs with / prefix', () => {
    render(<AutocompleteDropdown type="command" options={commands} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('/groceries')).toBeInTheDocument();
    expect(screen.getByText('/transport')).toBeInTheDocument();
  });

  it('renders command labels', () => {
    render(<AutocompleteDropdown type="command" options={commands} activeIndex={0} onSelect={() => {}} />);
    expect(screen.getByText('Groceries')).toBeInTheDocument();
  });

  it('highlights the active command', () => {
    render(<AutocompleteDropdown type="command" options={commands} activeIndex={0} onSelect={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[0].className.split(' ')).toContain('bg-stone-50');
    expect(buttons[1].className.split(' ')).not.toContain('bg-stone-50');
  });

  it('calls onSelect with the correct command on mousedown', () => {
    const onSelect = jest.fn();
    render(<AutocompleteDropdown type="command" options={commands} activeIndex={0} onSelect={onSelect} />);
    fireEvent.mouseDown(screen.getAllByRole('button')[1]);
    expect(onSelect).toHaveBeenCalledWith(commands[1]);
  });
});
