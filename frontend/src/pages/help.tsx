import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Role } from '@/api/types';
import { useSession } from '@/features/auth/store';
import { PageHeader } from '@/components/states';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { projectOwner } from '@/content/policies';

const guides: Record<Role, string[]> = {
  student: ['booking', 'schedule', 'profile', 'call'],
  tutor: ['tutor', 'call', 'profile'],
  parent: ['parent', 'profile'],
  admin: ['admin', 'profile'],
};
const links: Record<string, string> = {
  booking: '/tutors',
  schedule: '/dashboard',
  profile: '/profile',
  tutor: '/bookings',
  parent: '/dashboard',
  admin: '/admin',
  call: '/lessons',
};

export default function HelpPage() {
  const { t, i18n } = useTranslation();
  const user = useSession((state) => state.user);
  const [role, setRole] = useState<Role>(user?.role || 'student');
  const locale = i18n.resolvedLanguage || 'ru';
  return (
    <div className="page">
      <PageHeader title={t('help.title')} description={t('help.description')} />
      <Select
        aria-label={t('Роль')}
        value={role}
        onValueChange={(value) => setRole(value as Role)}
        options={Object.keys(guides).map((value) => ({ value, label: t(`help.role.${value}`) }))}
      />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {guides[role].map((guide) => (
          <Card key={guide} className="min-w-0 space-y-4">
            <h2 className="section-title">{t(`help.${guide}.title`)}</h2>
            <ol className="list-decimal space-y-2 pl-5">
              {[1, 2, 3].map((step) => (
                <li key={step}>{t(`help.${guide}.${step}`)}</li>
              ))}
            </ol>
            <a
              href={`/help/${guide}-${locale}.png`}
              target="_blank"
              rel="noreferrer"
              className="block rounded-md border focus-visible:outline-ring"
            >
              <img
                loading="lazy"
                src={`/help/${guide}-${locale}.png`}
                alt={t(`help.${guide}.title`)}
                className="max-h-96 w-full rounded-md object-cover object-top"
              />
            </a>
            <p className="text-xs text-muted-foreground">{t('help.demoScreenshots')}</p>
            <Link to={links[guide]} className="landing-text-link">
              {t('help.open')}
            </Link>
          </Card>
        ))}
      </div>
      <Card className="space-y-3">
        <h2 className="section-title">{t('help.support')}</h2>
        <p>{t('help.supportHint')}</p>
        <a className="landing-text-link" href={`mailto:${projectOwner.email}`}>
          {projectOwner.email}
        </a>
        <div className="flex flex-wrap gap-5">
          <Link className="landing-text-link" to="/terms">
            {t('help.terms')}
          </Link>
          <Link className="landing-text-link" to="/privacy">
            {t('help.privacy')}
          </Link>
        </div>
      </Card>
    </div>
  );
}
