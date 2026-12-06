import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from './input';

export function CityInput({
  id,
  value,
  onValueChange,
  cities,
  placeholder,
  disabled = false,
}: {
  id: string;
  disabled?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  cities: string[];
  placeholder: string;
}) {
  const { t } = useTranslation();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = cities.filter(
    (city) => !value || city.toLocaleLowerCase().includes(value.toLocaleLowerCase())
  );
  const expanded = open && cities.length > 0;

  useEffect(() => {
    if (expanded && active >= 0)
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [expanded, active, listId]);

  function pick(city: string) {
    onValueChange(city);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  }

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return;

      event.preventDefault();
      setOpen(true);
      setActive((index) =>
        event.key === 'ArrowDown'
          ? Math.min(index + 1, matches.length - 1)
          : index < 0
            ? matches.length - 1
            : Math.max(0, index - 1)
      );
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    } else if (event.key === 'Tab') {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <Popover.Root
      open={expanded}
      onOpenChange={(next) => {
        setOpen(next);
        setActive(-1);
      }}
    >
      <Popover.Anchor asChild>
        <div ref={anchor} className="relative">
          <Input
            ref={input}
            id={id}
            disabled={disabled}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
            value={value}
            maxLength={80}
            autoComplete="off"
            placeholder={placeholder}
            className="pr-12"
            onKeyDown={keys}
            onChange={(e) => {
              onValueChange(e.target.value);
              setActive(-1);
              setOpen(true);
            }}
          />
          <button
            type="button"
            aria-label={t('controls.cities')}
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            disabled={disabled || !cities.length}
            className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-md text-accent-foreground transition-colors hover:bg-muted disabled:opacity-40"
            onClick={() => {
              setOpen(!expanded);
              setActive(-1);
              input.current?.focus();
            }}
          >
            <ChevronDown
              aria-hidden
              className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id={listId}
          role="listbox"
          aria-label={t('landing.search.city')}
          sideOffset={8}
          collisionPadding={12}
          align="start"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (anchor.current?.contains(e.target as Node)) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            setOpen(false);
            setActive(-1);
            input.current?.focus();
          }}
          className="z-80 max-h-64 w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_14px_38px_-16px_rgba(64,35,16,.3)]"
        >
          {!matches.length && (
            <p className="px-3 py-2 text-sm text-muted-foreground">{t('controls.customCity')}</p>
          )}
          {matches.map((city, index) => (
            <div
              id={`${listId}-${index}`}
              key={city}
              role="option"
              aria-selected={value === city}
              onMouseDown={(e) => e.preventDefault()}
              onPointerMove={() => setActive(index)}
              onClick={() => pick(city)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm ${active === index ? 'bg-accent text-accent-foreground' : ''}`}
            >
              <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1 break-words">{city}</span>
              {value === city && <Check aria-hidden className="size-4 text-accent-foreground" />}
            </div>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
