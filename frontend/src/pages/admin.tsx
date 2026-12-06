import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, PageHeader } from '@/components/states';
import { AdminUsers } from '@/features/admin/users';
import { AdminSubjects } from '@/features/admin/subjects';
import { AdminLessons } from '@/features/admin/lessons';
import { AdminStatistics } from '@/features/admin/statistics';
import { AdminEntities } from '@/features/admin/entities';
const sections = {
  users: AdminUsers,
  subjects: AdminSubjects,
  lessons: AdminLessons,
  stats: AdminStatistics,
  entities: AdminEntities,
};

export default function AdminPage() {
  const { t } = useTranslation();
  const section = useParams().section || 'stats';
  const Section = sections[section as keyof typeof sections];

  if (!Section)
    return (
      <>
        <EmptyState title={t('admin.unknownSection')} description={t('admin.chooseSection')} />
        <Link to="/admin" className="font-semibold underline">
          {t('admin.stats')}
        </Link>
      </>
    );

  return (
    <>
      <PageHeader title={t(`admin.${section}`)} description={t(`admin.${section}Hint`)} />
      <Section key={section} />
    </>
  );
}
