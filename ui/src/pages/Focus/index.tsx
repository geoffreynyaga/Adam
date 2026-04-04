import { Outlet } from 'react-router-dom';
import { PageWrapper } from '@/components/layout/PageWrapper';

export function Focus() {
  return (
    <PageWrapper title="Focus" subtitle="One thing at a time.">
      <Outlet />
    </PageWrapper>
  );
}
