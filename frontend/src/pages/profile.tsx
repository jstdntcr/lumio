import { SecurityPanel } from '@/features/auth/security-panel';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/states';
import { Card } from '@/components/ui/card';
import { PreferenceControls } from '@/components/preferences';
import { useSession } from '@/features/auth/store';
import { displayName } from '@/lib/utils';
export default function ProfilePage(){const {t}=useTranslation();const user=useSession(s=>s.user)!;return <><PageHeader title={t('Профиль')} description={t('Данные вашего аккаунта.')}/><Card className="space-y-6"><dl className="grid gap-6 sm:grid-cols-2">{[[t('Имя'),displayName(user)],['Email',user.email],[t('Роль'),t({student:'Ученик',tutor:'Репетитор',parent:'Родитель',admin:'Администратор'}[user.role])]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold">{value}</dd></div>)}</dl><PreferenceControls/></Card><SecurityPanel/></>;}
