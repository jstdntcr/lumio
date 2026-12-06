import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Tutor } from '@/api/types';
import { intlLocales } from '@/i18n';
import { usePreferences } from '@/i18n/preferences';
import { safeExternalUrl } from '@/lib/utils';
import { Avatar } from './ui/avatar';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { TutorPrice } from './tutor-price';

export function TutorCard({
  tutor,
  heading: Heading = 'h2',
}: {
  tutor: Tutor;
  heading?: 'h2' | 'h3';
}) {
  const { t } = useTranslation();
  const locale = usePreferences((s) => s.locale);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = tutor.photoUrl && safeExternalUrl(tutor.photoUrl);

  return (
    <Card className="flex h-full min-w-0 flex-col gap-4 border border-border">
      <div className="flex items-center gap-3">
        {photo && failedPhoto !== photo ? (
          <img
            src={photo}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedPhoto(photo)}
            className="size-14 shrink-0 rounded-full object-cover"
          />
        ) : (
          <Avatar name={tutor.name} className="size-14 text-lg" />
        )}
        <div className="min-w-0">
          <Heading className="break-words font-serif text-lg font-extrabold">{tutor.name}</Heading>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            {tutor.city || t('Онлайн')}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {tutor.subjects.map((subject) => (
          <Badge key={subject.id}>{subject.name}</Badge>
        ))}
      </div>
      {tutor.bio && <p className="line-clamp-3 text-sm text-muted-foreground">{tutor.bio}</p>}
      <p className="flex items-center gap-2 text-sm">
        <Star aria-hidden className="size-4 shrink-0 text-accent-foreground" />
        {tutor.reviewCount
          ? `${new Intl.NumberFormat(intlLocales[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(tutor.rating)} · ${t('reviews', { count: tutor.reviewCount })}`
          : t('Пока без отзывов')}
      </p>
      <div className="mt-auto space-y-4">
        <TutorPrice amount={tutor.hourlyRate} />
        <Button variant="secondary" className="w-full" asChild>
          <Link to={`/tutors/${tutor.id}`}>{t('О преподавателе')}</Link>
        </Button>
      </div>
    </Card>
  );
}
