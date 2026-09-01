import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { SubtaskTree } from '@/components/tasks/SubtaskTree';

const items = [
  { id: 'notify', title: 'Notify repository maintainer', status: 'active' as const },
  { id: 'draft', title: 'Open draft pull request', status: 'active' as const },
  { id: 'review', title: 'Request engineer review', status: 'active' as const },
  { id: 'merge', title: 'Merge approved pull request', status: 'active' as const },
];

describe('SubtaskTree', () => {
  it('renders a proposed hierarchy as a read-only tree', () => {
    render(<SubtaskTree items={items} />);

    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText('Merge approved pull request')).toBeInTheDocument();
  });

  it('keeps saved-task checkbox behavior when interactive', () => {
    const onToggle = jest.fn();
    render(<SubtaskTree items={items} onToggle={onToggle} />);

    fireEvent.click(screen.getAllByRole('checkbox')[1]);

    expect(onToggle).toHaveBeenCalledWith(items[1]);
  });
});
