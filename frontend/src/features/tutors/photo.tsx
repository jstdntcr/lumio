import { useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { safeExternalUrl } from '@/lib/utils';

export function TutorPhoto({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = url && safeExternalUrl(url);

  return src && src !== failed ? (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className="size-24 shrink-0 rounded-full object-cover"
    />
  ) : (
    <Avatar name={name} className="size-24 text-3xl" />
  );
}
