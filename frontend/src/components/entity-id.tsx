import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

export function EntityId({ value }: { value: number | string }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md px-1 text-left font-mono text-xs text-muted-foreground hover:bg-muted"
      aria-label={`${t('admin.copyId')}: ${value}`}
      title={t('admin.copyId')}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(String(value));
          toast.success(t('admin.idCopied'));
        } catch {
          toast.error(t('admin.copyFailed'));
        }
      }}
    >
      <span className="break-all">#{value}</span>
      <Copy aria-hidden className="size-3.5 shrink-0" />
    </button>
  );
}
