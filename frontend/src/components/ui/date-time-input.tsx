import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import { Input } from './input';
import { Button } from './button';
import { Select } from './select';
import {
  dateFormat,
  displayDate,
  parseDate,
  maskDate,
  validTime,
  maskTime,
} from '@/lib/date-input';
import { dayKey, addDays } from '@/features/cabinet/dates';
import { inertOutside } from '@/lib/modal-focus';

const beMonths = [
  'студзень',
  'люты',
  'сакавік',
  'красавік',
  'май',
  'чэрвень',
  'ліпень',
  'жнівень',
  'верасень',
  'кастрычнік',
  'лістапад',
  'снежань',
];

export function DateTimeInput({
  id,
  value,
  onChange,
  min,
  max = '2100-12-31T23:59',
  disabled,
  required = false,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || 'ru';
  const format = dateFormat(locale);
  const lastEmitted = useRef(value);
  const [date, setDate] = useState(value.split('T')[0] || '');
  const [text, setText] = useState(displayDate(value.split('T')[0] || '', format));
  const [time, setTime] = useState(value.split('T')[1]?.slice(0, 5) || '');
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(
    () => new Date((value || dayKey(new Date())).slice(0, 7) + '-01T12:00:00')
  );
  const [focusedDay, setFocusedDay] = useState(date || dayKey(new Date()));
  const calendar = useRef<HTMLDivElement>(null);
  const minDate = min?.slice(0, 10) || '1900-01-01';
  const maxDate = max.slice(0, 10);
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    setDate(value.split('T')[0] || '');
    setText(displayDate(value.split('T')[0] || '', format));
    setTime(value.split('T')[1]?.slice(0, 5) || '');
  }, [value]);
  useEffect(() => setText(displayDate(date, format)), [format]);
  function emit(nextDate: string, nextTime: string) {
    const next = nextDate && validTime(nextTime) ? `${nextDate}T${nextTime}` : '';
    lastEmitted.current = next;
    onChange(next);
  }
  function choose(iso: string) {
    setDate(iso);
    setText(displayDate(iso, format));
    emit(iso, time);
    setOpen(false);
  }
  function moveMonth(next: Date) {
    const key = dayKey(next).slice(0, 7);
    const clamped =
      key < minDate.slice(0, 7)
        ? minDate.slice(0, 7)
        : key > maxDate.slice(0, 7)
          ? maxDate.slice(0, 7)
          : key;
    setMonth(new Date(clamped + '-01T12:00:00'));
    const candidate = focusedDay.slice(0, 7) === clamped ? focusedDay : `${clamped}-01`;
    setFocusedDay(candidate < minDate ? minDate : candidate > maxDate ? maxDate : candidate);
  }
  const weekdays =
    locale === 'be'
      ? ['Пн', 'Аў', 'Ср', 'Чц', 'Пт', 'Сб', 'Нд']
      : Array.from({ length: 7 }, (_, index) =>
          new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short' }).format(
            new Date(2026, 0, 5 + index)
          )
        );
  const monthName = (index: number) =>
    locale === 'be'
      ? beMonths[index]
      : new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ru-RU', { month: 'long' }).format(
          new Date(2026, index, 1)
        );
  const start = addDays(month, -((month.getDay() + 6) % 7));
  const times = [
    ...new Set([
      ...Array.from(
        { length: 96 },
        (_, index) =>
          `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`
      ),
      ...(validTime(time) ? [time] : []),
    ]),
  ].sort();
  return (
    <div id={id} role="group" aria-label={t('booking.when')} className="space-y-2">
      <div className="grid min-w-0 items-start gap-3 sm:grid-cols-2">
        <div className="field">
          <label className="label" htmlFor={`${id}-date`}>
            {t('booking.date')}
          </label>
          <div className="flex min-w-0 items-start gap-1">
            <div className="min-w-0 flex-1">
              <Input
                id={`${id}-date`}
                inputMode="numeric"
                autoComplete="off"
                required={required}
                disabled={disabled}
                maxLength={10}
                placeholder={format === 'mdy' ? 'MM/DD/YYYY' : 'DD.MM.YYYY'}
                data-date-format={format}
                data-min-date={minDate}
                data-max-date={maxDate}
                value={text}
                onChange={(event) => {
                  const next = maskDate(event.target.value, format);
                  setText(next);
                  const iso = parseDate(next, format);
                  setDate(iso);
                  emit(iso, time);
                }}
              />
            </div>
            <Popover.Root
              modal
              open={open}
              onOpenChange={(next) => {
                if (next) {
                  const initial = date || dayKey(new Date());
                  const clamped =
                    initial < minDate ? minDate : initial > maxDate ? maxDate : initial;
                  moveMonth(new Date(clamped + 'T12:00:00'));
                  setFocusedDay(clamped);
                }
                setOpen(next);
              }}
            >
              <Popover.Trigger asChild>
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={disabled}
                  aria-label={t('date.openCalendar')}
                  title={t('date.openCalendar')}
                >
                  <CalendarDays aria-hidden />
                </Button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  ref={inertOutside}
                  sideOffset={8}
                  collisionPadding={12}
                  onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    requestAnimationFrame(() =>
                      calendar.current
                        ?.querySelector<HTMLButtonElement>(`[data-date="${focusedDay}"]`)
                        ?.focus()
                    );
                  }}
                  className="z-80 w-[min(22rem,calc(100vw-2rem))] space-y-3 rounded-md border bg-popover p-3 text-popover-foreground shadow-lg"
                  aria-label={t('date.openCalendar')}
                >
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('date.previousMonth')}
                      disabled={dayKey(month).slice(0, 7) <= minDate.slice(0, 7)}
                      onClick={() =>
                        moveMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1, 12))
                      }
                    >
                      <ChevronLeft aria-hidden />
                    </Button>
                    <Select
                      aria-label={t('date.month')}
                      value={String(month.getMonth())}
                      onValueChange={(next) =>
                        moveMonth(new Date(month.getFullYear(), Number(next), 1, 12))
                      }
                      options={Array.from({ length: 12 }, (_, index) => ({
                        value: String(index),
                        label: monthName(index),
                      }))}
                      className="min-h-11 flex-1 px-2 text-sm"
                    />
                    <Select
                      aria-label={t('date.year')}
                      value={String(month.getFullYear())}
                      onValueChange={(next) =>
                        moveMonth(new Date(Number(next), month.getMonth(), 1, 12))
                      }
                      options={Array.from(
                        { length: Number(maxDate.slice(0, 4)) - Number(minDate.slice(0, 4)) + 1 },
                        (_, index) => ({
                          value: String(Number(minDate.slice(0, 4)) + index),
                          label: String(Number(minDate.slice(0, 4)) + index),
                        })
                      )}
                      className="min-h-11 px-2 text-sm"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('date.nextMonth')}
                      disabled={dayKey(month).slice(0, 7) >= maxDate.slice(0, 7)}
                      onClick={() =>
                        moveMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1, 12))
                      }
                    >
                      <ChevronRight aria-hidden />
                    </Button>
                  </div>
                  <div
                    ref={calendar}
                    role="grid"
                    aria-label={`${monthName(month.getMonth())} ${month.getFullYear()}`}
                    className="space-y-1"
                  >
                    <div role="row" className="grid grid-cols-7">
                      {weekdays.map((day) => (
                        <span
                          key={day}
                          role="columnheader"
                          className="text-center text-xs text-muted-foreground"
                        >
                          {day}
                        </span>
                      ))}
                    </div>
                    {Array.from({ length: 6 }, (_, week) => (
                      <div role="row" key={week} className="grid grid-cols-7">
                        {Array.from({ length: 7 }, (_, day) => {
                          const current = addDays(start, week * 7 + day);
                          const iso = dayKey(current);
                          const blocked = iso < minDate || iso > maxDate;
                          return (
                            <div role="gridcell" key={iso} aria-selected={iso === date}>
                              <button
                                type="button"
                                data-date={iso}
                                tabIndex={iso === focusedDay ? 0 : -1}
                                disabled={blocked}
                                aria-label={displayDate(iso, format)}
                                aria-current={iso === dayKey(new Date()) ? 'date' : undefined}
                                className={`grid min-h-11 w-full place-items-center rounded-md text-sm disabled:opacity-30 ${date === iso ? 'bg-primary font-bold text-primary-foreground' : 'hover:bg-muted'} ${current.getMonth() !== month.getMonth() ? 'text-muted-foreground' : ''}`}
                                onFocus={() => setFocusedDay(iso)}
                                onClick={() => choose(iso)}
                                onKeyDown={(event) => {
                                  const step: Record<string, number> = {
                                    ArrowLeft: -1,
                                    ArrowRight: 1,
                                    ArrowUp: -7,
                                    ArrowDown: 7,
                                    Home: -((current.getDay() + 6) % 7),
                                    End: 6 - ((current.getDay() + 6) % 7),
                                  };
                                  if (!(event.key in step)) return;
                                  event.preventDefault();
                                  const next = addDays(current, step[event.key]);
                                  const key = dayKey(next);
                                  if (key < minDate || key > maxDate) return;
                                  if (!calendar.current?.querySelector(`[data-date="${key}"]`))
                                    moveMonth(new Date(next.getFullYear(), next.getMonth(), 1, 12));
                                  setFocusedDay(key);
                                  requestAnimationFrame(() =>
                                    calendar.current
                                      ?.querySelector<HTMLButtonElement>(`[data-date="${key}"]`)
                                      ?.focus()
                                  );
                                }}
                              >
                                {current.getDate()}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-clock`}>
            {t('booking.time')}
          </label>
          <div className="flex min-w-0 items-start gap-1">
            <div className="min-w-0 flex-1">
              <Input
                id={`${id}-clock`}
                inputMode="numeric"
                required={required}
                disabled={disabled}
                maxLength={5}
                placeholder="HH:MM"
                pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                data-min-time={date === minDate ? min?.slice(11, 16) : undefined}
                data-max-time={date === maxDate ? max.slice(11, 16) : undefined}
                value={time}
                onChange={(event) => {
                  const next = maskTime(event.target.value);
                  setTime(next);
                  emit(date, next);
                }}
              />
            </div>
            <Select
              aria-label={t('date.chooseTime')}
              icon={<Clock aria-hidden className="size-5" />}
              disabled={disabled}
              value={validTime(time) ? time : ''}
              onValueChange={(next) => {
                setTime(next);
                emit(date, next);
              }}
              options={times.map((value) => ({
                value,
                label: value,
                disabled:
                  (date === minDate && !!min && value < min.slice(11, 16)) ||
                  (date === maxDate && value > max.slice(11, 16)),
              }))}
            />
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('date.formatHint', { format: format === 'mdy' ? 'MM/DD/YYYY' : 'DD.MM.YYYY' })}
      </p>
    </div>
  );
}
