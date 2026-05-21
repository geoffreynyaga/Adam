import 'sonner/dist/styles.css';

import { Toaster as SonnerToaster } from 'sonner';
import type { ComponentProps } from 'react';

type ToasterProps = ComponentProps<typeof SonnerToaster>;

export function Toaster({ ...props }: ToasterProps) {
  return (
    <SonnerToaster
      theme="light"
      position="top-center"
      visibleToasts={3}
      gap={8}
      mobileOffset={16}
      toastOptions={{
        duration: 1800,
        classNames: {
          toast: 'adam-toast',
          title: 'adam-toast-title',
          description: 'adam-toast-description',
          icon: 'adam-toast-icon',
        },
      }}
      {...props}
    />
  );
}
