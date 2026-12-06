import type { InputHTMLAttributes } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Checkbox({
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <span className="relative inline-grid size-5 shrink-0 place-items-center has-disabled:opacity-50">
      <input
        type="checkbox"
        className={cn(
          'peer size-5 cursor-pointer appearance-none rounded-[.4rem] border border-control bg-background transition-colors checked:border-primary checked:bg-primary hover:border-ring focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring disabled:cursor-not-allowed',
          className
        )}
        {...props}
      />
      <Check
        data-checkbox-indicator
        aria-hidden
        className="pointer-events-none absolute size-3.5 stroke-[2.5] text-primary-foreground opacity-0 peer-checked:opacity-100"
      />
    </span>
  );
}
