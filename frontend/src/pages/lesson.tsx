import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { resources } from '@/api/resources';
import { dateTime } from '@/lib/utils';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { statusLabels } from './lessons';
export default function LessonPage(){const {t}=useTranslation();const id=Number(useParams().id);const query=useQuery({queryKey:['private','lesson',id],queryFn:({signal})=>resources.lesson(id,signal),enabled:Number.isSafeInteger(id)&&id>0});if(!Number.isSafeInteger(id)||id<1)return <EmptyState title={t("Неверный адрес занятия")} description={t("Откройте занятие из своего расписания.")}/>;if(query.isPending)return <LoadingState/>;if(query.isError)return <ErrorState retry={()=>void query.refetch()}/>;const l=query.data;return <><Link to="/lessons" className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline">{t("Все занятия")}</Link><PageHeader title={l.topic} description={`${dateTime(l.scheduledAt)} · ${l.durationMinutes} ${t('мин.')}`}/><Badge>{t(statusLabels[l.status])}</Badge><Card className="space-y-5"><div><h2 className="section-title">{t("Преподаватель")}</h2><p className="mt-2">{l.tutor?.name||t("Не указан")}</p></div><div><h2 className="section-title">{t("Участники")}</h2><ul className="mt-2 list-inside list-disc">{l.students.map(s=><li key={s.id}>{s.name}</li>)}</ul></div>{l.notes&&<div><h2 className="section-title">{t("Итоги занятия")}</h2><p className="mt-2 whitespace-pre-wrap">{l.notes}</p></div>}</Card></>;}
