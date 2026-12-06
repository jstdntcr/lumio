import { useTranslation } from 'react-i18next';
import { useLocation, Link } from 'react-router-dom';
import type { Locale } from '@/api/types';
import { policies, projectOwner } from '@/content/policies';
import { PageHeader } from '@/components/states';

export default function PolicyPage() {
  const { i18n, t } = useTranslation();
  const kind = useLocation().pathname === '/privacy' ? 'privacy' : 'terms';
  const policy = policies[(i18n.resolvedLanguage as Locale) || 'ru'][kind];
  return (
    <article className="page max-w-4xl">
      <PageHeader title={policy.title} description={policy.intro} />
      <p className="text-sm text-muted-foreground">
        {t('help.version')}: {projectOwner.version}
      </p>
      {policy.sections.map((section) => (
        <section key={section.title} className="space-y-3 border-t pt-5">
          <h2 className="section-title">{section.title}</h2>
          {section.paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      ))}
      <div className="flex flex-wrap gap-5 border-t pt-5">
        <a className="landing-text-link" href={`mailto:${projectOwner.email}`}>
          {projectOwner.email}
        </a>
        <a
          className="landing-text-link"
          href={projectOwner.github}
          target="_blank"
          rel="noreferrer"
        >
          GitHub · jstdntcr
        </a>
        <Link className="landing-text-link" to="/help">
          {t('help.title')}
        </Link>
      </div>
    </article>
  );
}
