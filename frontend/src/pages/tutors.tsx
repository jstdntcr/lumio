import { intlLocales } from '@/i18n';
import { usePreferences } from '@/i18n/preferences';
import { TutorPrice } from '@/components/tutor-price';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { resources } from '@/api/resources';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/pagination';
export default function TutorsPage(){const {t}=useTranslation();const locale=usePreferences(s=>s.locale);const [offset,setOffset]=useState(0);const query=useQuery({queryKey:['public','tutors',offset],queryFn:({signal})=>resources.tutors(offset,signal)});return <div className="page"><PageHeader title={t("Репетиторы")} description={t("Познакомьтесь с преподавателями и предметами, которые они ведут.")}/>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:<>{!query.data.items.length?<EmptyState title={t("Репетиторов пока нет")} description={t("Здесь появятся преподаватели, доступные на платформе.")}/>:<div className="grid gap-5 md:grid-cols-2">{query.data.items.map(tutor=><Card key={tutor.id} className="flex flex-col gap-4"><div className="flex items-center gap-4"><Avatar name={tutor.name} className="size-16 text-xl"/><div><h2 className="section-title">{tutor.name}</h2><p className="text-sm text-muted-foreground">{tutor.city||t("Онлайн")}</p></div></div><div className="flex flex-wrap gap-2">{tutor.subjects.map(s=><Badge key={s.id}>{s.name}</Badge>)}</div>{tutor.bio&&<p className="line-clamp-3 text-muted-foreground">{tutor.bio}</p>}<TutorPrice amount={tutor.hourlyRate}/><div className="mt-auto flex flex-wrap items-center justify-between gap-3"><span className="inline-flex items-center gap-2 text-sm"><Star className="size-4" aria-hidden/>{tutor.reviewCount?`${new Intl.NumberFormat(intlLocales[locale],{minimumFractionDigits:1,maximumFractionDigits:1}).format(tutor.rating)} · ${t('reviews',{count:tutor.reviewCount})}`:t("Пока без отзывов")}</span><Button variant="secondary" asChild><Link to={`/tutors/${tutor.id}`}>{t("О преподавателе")}</Link></Button></div></Card>)}</div>}<Pagination {...query.data} onChange={setOffset}/></>}</div>;}
