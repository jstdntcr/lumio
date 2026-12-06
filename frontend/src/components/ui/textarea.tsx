import { useId, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useFieldValidation, validateField, shouldValidateOnBlur } from './form';
import { cn } from '@/lib/utils';

export function Textarea({
  id: suppliedId,
  className,
  onBlur,
  onChange,
  ...props
}: ComponentProps<'textarea'>) {
  const generated = useId();
  const id = suppliedId || generated;
  const { t } = useTranslation();
  const { errors, clear } = useFieldValidation();
  const [issue, setIssue] = useState('');
  const error = issue || errors[id];
  return (
    <>
      <textarea
        {...props}
        id={id}
        maxLength={props.maxLength ?? 10000}
        className={cn(
          'min-w-0 max-w-full rounded-md border border-control bg-background p-3 aria-invalid:border-destructive',
          className
        )}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={
          [props['aria-describedby'], error ? `${id}-error` : ''].filter(Boolean).join(' ') ||
          undefined
        }
        onBlur={(event) => {
          if (shouldValidateOnBlur(event.currentTarget, event.relatedTarget))
            setIssue(validateField(event.currentTarget, t));
          onBlur?.(event);
        }}
        onChange={(event) => {
          if (issue || errors[id]) {
            const next = validateField(event.currentTarget, t);
            setIssue(next);
            if (!next) clear(id);
          }
          onChange?.(event);
        }}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
