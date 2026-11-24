import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { resources } from '@/api/resources';
import { dateTime } from '@/lib/utils';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/pagination';
export const statusLabels={planned:'Запланировано',done:'Завершено',cancelled:'Отменено'};
export default function LessonsPage(){const {t}=useTranslation();const [offset,setOffset]=useState(0);const query=useQuery({queryKey:['private','lessons',offset],queryFn:({signal})=>resources.lessons(offset,signal)});return <><PageHeader title={t("Занятия")} description={t("Ваше расписание и история занятий.")}/>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:<>{query.data.items.length?<div className="grid gap-4 md:grid-cols-2">{query.data.items.map(l=><Card key={l.id} className="flex flex-col gap-4"><div className="flex flex-wrap justify-between gap-2"><Badge className={l.status==='done'?'bg-secondary text-secondary-foreground':l.status==='cancelled'?'bg-muted text-muted-foreground':''}>{t(statusLabels[l.status])}</Badge><time className="text-sm" dateTime={l.scheduledAt}>{dateTime(l.scheduledAt)}</time></div><h2 className="section-title">{l.topic}</h2><p className="text-muted-foreground">{l.subject?.name||t("Занятие")} · {l.tutor?.name||t("Репетитор")}</p><p className="text-sm text-muted-foreground">{l.students.map(s=>s.name).join(', ')} · {l.durationMinutes} {t('мин.')}</p><Button className="mt-auto self-start" variant="secondary" asChild><Link to={`/lessons/${l.id}`}>{t("Подробнее")}</Link></Button></Card>)}</div>:<EmptyState title={t("Занятий пока нет")} description={t("После подтверждения заявки занятия появятся здесь.")}/>}<Pagination {...query.data} onChange={setOffset}/></>}</>;}
