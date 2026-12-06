import { useTranslation } from 'react-i18next';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useCallback, useRef, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { inertOutside } from '@/lib/modal-focus';

export const Dialog = DialogPrimitive.Root;

export const DialogTrigger = DialogPrimitive.Trigger;

export const DialogTitle = DialogPrimitive.Title;

export const DialogDescription = DialogPrimitive.Description;

export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  closeDisabled = false,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  closeDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const returnFocus = useRef<HTMLElement | null>(null);
  const contentRef = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;

    const active = element.ownerDocument.activeElement;

    if (active instanceof HTMLElement && !element.contains(active)) returnFocus.current = active;

    return inertOutside(element);
  }, []);

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/35 backdrop-blur-xs" />
      <DialogPrimitive.Content
        ref={contentRef}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto rounded-xl bg-popover p-7 text-popover-foreground shadow-xl',
          className
        )}
        {...props}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event);

          const target = returnFocus.current;

          if (
            !event.defaultPrevented &&
            target?.isConnected &&
            !target.closest('[inert]') &&
            target.getClientRects().length > 0
          ) {
            event.preventDefault();
            target.focus({ preventScroll: true });
          }
        }}
      >
        {children}
        <DialogPrimitive.Close asChild disabled={closeDisabled}>
          <Button
            disabled={closeDisabled}
            variant="ghost"
            size="icon"
            aria-label={t('Закрыть')}
            className="absolute top-3 right-3"
          >
            <X />
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
