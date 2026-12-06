import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { inertOutside } from '@/lib/modal-focus';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { useFieldValidation } from './form';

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
  icon?: ReactNode;
  'aria-label'?: string;
}
// Radix reserves an empty value for the placeholder; our optional filters have an explicit "any" item.
const anyValue = '__lumio_any__';

export function Select({
  id: suppliedId,
  value,
  onValueChange,
  options,
  disabled,
  required,
  name,
  className,
  icon,
  'aria-label': label,
}: SelectProps) {
  const generated = useId();
  const id = suppliedId || generated;
  const { errors, clear } = useFieldValidation();
  return (
    <>
      <SelectPrimitive.Root
        value={value || anyValue}
        onValueChange={(next) => {
          clear(id);
          onValueChange(next === anyValue ? '' : next);
        }}
        disabled={disabled}
        required={required}
        name={name}
      >
        <SelectPrimitive.Trigger
          id={id}
          aria-label={label}
          aria-required={required || undefined}
          aria-invalid={errors[id] ? true : undefined}
          aria-describedby={errors[id] ? `${id}-error` : undefined}
          title={
            icon
              ? `${label}: ${options.find((option) => option.value === value)?.label || value}`
              : undefined
          }
          data-value={value}
          className={cn(
            'group inline-flex min-h-12 max-w-full min-w-0 items-center justify-between gap-3 rounded-md border border-control aria-invalid:border-destructive bg-background px-4 py-2.5 text-left text-base font-medium transition-colors hover:border-ring/50 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-ring [&>span:first-child]:truncate',
            className,
            icon && 'size-11 min-h-11 shrink-0 justify-center gap-0 px-0 py-0'
          )}
        >
          {icon}
          <span className={icon ? 'sr-only' : undefined}>
            <SelectPrimitive.Value />
          </span>
          {!icon && (
            <SelectPrimitive.Icon asChild>
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-accent-foreground transition-transform group-data-[state=open]:rotate-180"
              />
            </SelectPrimitive.Icon>
          )}
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            ref={inertOutside}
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
      {errors[id] && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors[id]}
        </p>
      )}
    </>
  );
}
