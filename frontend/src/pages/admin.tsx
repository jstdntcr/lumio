import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { resources } from '@/api/resources';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/states';
import { Card } from '@/components/ui/card';
export default function AdminPage(){const {t}=useTranslation();const query=useQuery({queryKey:['private','admin','subjects'],queryFn:({signal})=>resources.subjects(signal)});return <><PageHeader title={t("Предметы платформы")} description={t("Предметы, по которым проходят занятия.")}/>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:query.data.length?<Card><ul className="divide-y">{query.data.map(subject=><li key={subject.id} className="py-4 font-semibold">{subject.name}</li>)}</ul></Card>:<EmptyState title={t("Предметов пока нет")} description={t("Список предметов платформы пуст.")}/>}</>;}
