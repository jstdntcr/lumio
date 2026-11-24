import { PageHeader } from '@/components/states';
import { Card } from '@/components/ui/card';
import { useSession } from '@/features/auth/store';
import { displayName } from '@/lib/utils';
export default function ProfilePage(){const user=useSession(s=>s.user)!;return <><PageHeader title="Профиль" description="Данные вашего аккаунта."/><Card><dl className="grid gap-6 sm:grid-cols-2">{[['Имя',displayName(user)],['Email',user.email],['Роль',{student:'Ученик',tutor:'Репетитор',parent:'Родитель',admin:'Администратор'}[user.role]],['Язык аккаунта',{ru:'RU · Русский',en:'EN · English',be:'BY · Беларуская'}[user.locale]],['Валюта аккаунта',user.currency]].map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold">{value}</dd></div>)}</dl></Card></>;}
