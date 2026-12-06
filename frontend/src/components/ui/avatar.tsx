import { useState } from 'react';
import { cn, initials, safeExternalUrl } from '@/lib/utils';

export function Avatar({
  name,
  url,
  className,
}: {
  name: string;
  url?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = url ? safeExternalUrl(url) : null;
  const classes = cn(
    'inline-grid size-12 shrink-0 place-items-center rounded-full bg-secondary font-bold text-secondary-foreground',
    className
  );

  return src && src !== failed ? (
    <img
      aria-hidden
      alt=""
      src={src}
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={cn(classes, 'object-cover')}
    />
  ) : (
    <span aria-hidden className={classes}>
      {initials(name)}
    </span>
  );
}
