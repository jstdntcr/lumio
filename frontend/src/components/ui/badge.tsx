import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-md bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground',
        className
      )}
      {...props}
    />
  );
}
