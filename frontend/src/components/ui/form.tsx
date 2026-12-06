import { createContext, useContext, useId, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { parseDate, validTime, displayDate } from '@/lib/date-input';

const ValidationContext = createContext<{
  errors: Record<string, string>;
  clear: (id: string) => void;
}>({ errors: {}, clear: () => {} });
export const useFieldValidation = () => useContext(ValidationContext);

export function shouldValidateOnBlur(
  field: HTMLInputElement | HTMLTextAreaElement,
  next: EventTarget | null
) {
  return !(
    field.form &&
    next instanceof HTMLElement &&
    next.closest('form') === field.form &&
    next.closest('button,input[type="submit"]')
  );
}

export function validateField(
  field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  t: TFunction
) {
  if (
    field.disabled ||
    (field instanceof HTMLInputElement &&
      ['hidden', 'submit', 'button', 'reset'].includes(field.type))
  )
    return '';
  field.setCustomValidity('');
  const value = field.value;
  const type =
    field instanceof HTMLInputElement ? field.dataset.fieldType || field.type : field.type;
  let issue = '';
  if (field instanceof HTMLInputElement && field.dataset.dateFormat && value) {
    const format = field.dataset.dateFormat;
    const iso = parseDate(value, format);
    if (!iso) issue = t('validation.date');
    else if (field.dataset.minDate && iso < field.dataset.minDate)
      issue = t('date.minimum', { date: displayDate(field.dataset.minDate, format) });
    else if (field.dataset.maxDate && iso > field.dataset.maxDate)
      issue = t('date.maximum', { date: displayDate(field.dataset.maxDate, format) });
  }
  if (
    field instanceof HTMLInputElement &&
    (field.dataset.minTime || field.dataset.maxTime) &&
    value &&
    validTime(value)
  ) {
    if (field.dataset.minTime && value < field.dataset.minTime)
      issue = t('validation.min', { value: field.dataset.minTime });
    if (field.dataset.maxTime && value > field.dataset.maxTime)
      issue = t('validation.max', { value: field.dataset.maxTime });
  }
  if (field.required && !value.trim() && type !== 'password') issue = t('validation.required');
  if (value && type === 'url') {
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
        issue = t('validation.url');
    } catch {
      issue = t('validation.url');
    }
  }
  if (value && type === 'email' && !/^[^\s@,;<>"\\]+@[^\s@,;<>"\\]+\.[^\s@,;<>"\\]+$/.test(value))
    issue = t('validation.email');
  if (type === 'password' && new TextEncoder().encode(value).length > 72)
    issue = t('validation.passwordBytes');
  if ('minLength' in field && field.minLength > 0 && value && value.length < field.minLength)
    issue = t('validation.minLength', { count: field.minLength });
  if ('maxLength' in field && field.maxLength > 0 && value.length > field.maxLength)
    issue = t('validation.maxLength', { count: field.maxLength });
  if (
    field instanceof HTMLInputElement &&
    field.type === 'tel' &&
    value.trim() &&
    !/^\+?(?:[0-9][ ()-]*){7,15}$/.test(value.trim())
  )
    issue = t('validation.phone');
  if (
    field instanceof HTMLInputElement &&
    ['date', 'datetime-local'].includes(field.type) &&
    value &&
    !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value)
  )
    issue = t('validation.date');
  if (issue) field.setCustomValidity(issue);
  const v = field.validity;
  if (v.valid) return '';
  if (issue) return issue;
  if (v.valueMissing) return t('validation.required');
  if (v.typeMismatch) return t(field.type === 'email' ? 'validation.email' : 'validation.url');
  if (v.rangeUnderflow) return t('validation.min', { value: (field as HTMLInputElement).min });
  if (v.rangeOverflow) return t('validation.max', { value: (field as HTMLInputElement).max });
  if (v.tooShort)
    return t('validation.minLength', { count: (field as HTMLInputElement).minLength });
  if (v.tooLong) return t('validation.maxLength', { count: (field as HTMLInputElement).maxLength });
  if (v.badInput || v.stepMismatch) return t('validation.number');
  return t('validation.invalid');
}

export function Form({ children, onSubmit, onChange, ...props }: ComponentProps<'form'>) {
  const { t } = useTranslation();
  const prefix = useId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const clear = (id: string) =>
    setErrors((previous) => {
      if (!previous[id]) return previous;
      const next = { ...previous };
      delete next[id];
      return next;
    });
  return (
    <ValidationContext.Provider value={{ errors, clear }}>
      <form
        {...props}
        noValidate
        onChange={(event) => {
          const field = event.target;
          if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement
          ) {
            const issue = validateField(field, t);
            if (!issue) {
              clear(field.id);
              field.removeAttribute('aria-invalid');
            }
          }
          onChange?.(event);
        }}
        onSubmit={(event) => {
          const next: Record<string, string> = {};
          let first: HTMLElement | undefined;
          event.currentTarget
            .querySelectorAll('input,textarea,select')
            .forEach((element, index) => {
              const field = element as HTMLInputElement;
              const issue = validateField(field, t);
              if (!issue) return;
              field.id ||= `${prefix}-${index}`;
              next[field.id] = issue;
              field.setAttribute('aria-invalid', 'true');
              first ||= field;
            });
          event.currentTarget
            .querySelectorAll<HTMLElement>('[role="combobox"][aria-required="true"]')
            .forEach((field) => {
              if (!field.dataset.value) {
                next[field.id] = t('validation.required');
                field.setAttribute('aria-invalid', 'true');
                first ||= field;
              }
            });
          setErrors(next);
          if (Object.keys(next).length) {
            event.preventDefault();
            first?.focus();
            return;
          }
          onSubmit?.(event);
        }}
      >
        {Object.keys(errors).length > 0 && (
          <p
            role="alert"
            className="col-span-full rounded-md border border-destructive bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            {t('validation.summary')}
          </p>
        )}
        {children}
      </form>
    </ValidationContext.Provider>
  );
}
