import { useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig, LazyMotion, domAnimation } from 'framer-motion';
import { Toaster } from 'sonner';
import { queryClient } from '@/lib/query-client';
import { bootstrapSession } from '@/features/auth/session';
import { useTheme } from '@/theme';

export function Providers({ children }: { children: ReactNode }) {
  const resolvedTheme = useTheme((state) => state.resolvedTheme);

  useEffect(() => {
    if (window.location.pathname !== '/auth/callback') void bootstrapSession();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>{children}</LazyMotion>
        <Toaster
          richColors
          closeButton
          theme={resolvedTheme}
          position="bottom-right"
          toastOptions={{
            style: {
              background: 'var(--popover)',
              color: 'var(--popover-foreground)',
              borderColor: 'var(--border)',
            },
          }}
        />
      </MotionConfig>
    </QueryClientProvider>
  );
}
