import { useEffect, useId, useRef, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFieldValidation, validateField, shouldValidateOnBlur } from './form';

export function Input({
  className,
  id: suppliedId,
  type = 'text',
  onBlur,
  onChange,
  onInvalid,
  ref: forwardedRef,
  ...props
}: ComponentProps<'input'>) {
  const generated = useId();
  const id = suppliedId || generated;
  const { t } = useTranslation();
  const { errors, clear } = useFieldValidation();
  const [issue, setIssue] = useState('');
  const [visible, setVisible] = useState(false);
  const localRef = useRef<HTMLInputElement | null>(null);
  const error = issue || errors[id];
  useEffect(() => {
    if (localRef.current && (issue || errors[id])) {
      const next = validateField(localRef.current, t);
      setIssue(next);
      if (!next) clear(id);
    }
  }, [props.value]);
  const control = (
    <input
      className={cn(
        'min-h-12 w-full min-w-0 max-w-full rounded-md border border-control bg-background px-3 py-3 text-base placeholder:text-muted-foreground aria-invalid:border-destructive disabled:opacity-50',
        className,
        type === 'password' && 'pr-12'
      )}
      {...props}
      id={id}
      data-field-type={type}
      maxLength={type === 'tel' ? 40 : (props.maxLength ?? (type === 'password' ? 72 : 255))}
      type={type === 'password' && visible ? 'text' : type}
      ref={(element) => {
        localRef.current = element;
        if (typeof forwardedRef === 'function') return forwardedRef(element);
        if (forwardedRef) forwardedRef.current = element;
      }}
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
        if (
          ['date', 'datetime-local'].includes(type) &&
          /^\d{5,}-/.test(event.currentTarget.value)
        ) {
          event.currentTarget.value = '';
          setIssue(t('validation.date'));
        }
        if (issue || errors[id]) {
          const next = validateField(event.currentTarget, t);
          setIssue(next);
          if (!next) clear(id);
        }
        onChange?.(event);
      }}
      onInvalid={(event) => {
        event.preventDefault();
        setIssue(validateField(event.currentTarget, t));
        onInvalid?.(event);
      }}
      max={
        props.max ||
        (type === 'date'
          ? '2100-12-31'
          : type === 'datetime-local'
            ? '2100-12-31T23:59'
            : undefined)
      }
    />
  );
  return (
    <>
      {type === 'password' ? (
        <div className="relative min-w-0">
          {control}
          <button
            type="button"
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted-foreground hover:text-foreground"
            aria-label={t(visible ? 'validation.hidePassword' : 'validation.showPassword')}
            aria-pressed={visible}
            disabled={props.disabled}
            onClick={() => {
              setVisible(!visible);
              localRef.current?.focus();
            }}
          >
            {visible ? (
              <EyeOff aria-hidden className="size-5" />
            ) : (
              <Eye aria-hidden className="size-5" />
            )}
          </button>
        </div>
      ) : (
        control
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
