import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  lang?: string;
}

interface SelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  disabled?: boolean;
  required?: boolean;
  name?: string;
  className?: string;
  'aria-label'?: string;
}
// Radix reserves an empty value for the placeholder; our optional filters have an explicit "any" item.
const anyValue = '__lumio_any__';

export function Select({
  id,
  value,
  onValueChange,
  options,
  disabled,
  required,
  name,
  className,
  'aria-label': label,
}: SelectProps) {
  return (
    <SelectPrimitive.Root
      value={value || anyValue}
      onValueChange={(next) => onValueChange(next === anyValue ? '' : next)}
      disabled={disabled}
      required={required}
      name={name}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={label}
        data-value={value}
        className={cn(
          'group inline-flex min-h-12 max-w-full min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-background px-4 py-2.5 text-left text-base font-medium transition-colors hover:border-ring/50 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-ring [&>span:first-child]:truncate',
          className
        )}
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-accent-foreground transition-transform group-data-[state=open]:rotate-180"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={8}
          collisionPadding={12}
          className="z-80 max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_14px_38px_-16px_rgba(64,35,16,.3)]"
        >
          <SelectPrimitive.ScrollUpButton className="flex h-7 items-center justify-center text-accent-foreground">
            <ChevronUp aria-hidden className="size-4" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="p-1.5">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value || anyValue}
                value={option.value || anyValue}
                data-value={option.value}
                lang={option.lang}
                disabled={option.disabled}
                className="relative flex min-h-11 cursor-pointer items-center rounded-xl py-2 pr-10 pl-3 text-sm leading-snug outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[state=checked]:font-semibold"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3 flex items-center text-accent-foreground">
                  <Check aria-hidden className="size-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="flex h-7 items-center justify-center text-accent-foreground">
            <ChevronDown aria-hidden className="size-4" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
