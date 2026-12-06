import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

type FormDialogProps = {
  title: ReactNode;
  description: ReactNode;
  pending: boolean;
  onClose: () => void;
  children: ReactNode;
  descriptionClassName?: string;
};

export function FormDialog({
  title,
  description,
  pending,
  onClose,
  children,
  descriptionClassName = 'text-sm text-muted-foreground',
}: FormDialogProps) {
  function close(open: boolean) {
    if (!open && !pending) onClose();
  }

  function preventClose(event: { preventDefault: () => void }) {
    if (pending) event.preventDefault();
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        closeDisabled={pending}
        onEscapeKeyDown={preventClose}
        onPointerDownOutside={preventClose}
      >
        <DialogTitle className="section-title pr-8">{title}</DialogTitle>
        <DialogDescription className={descriptionClassName}>{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
