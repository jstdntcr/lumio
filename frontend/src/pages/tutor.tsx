import { TutorPrice } from '@/components/tutor-price';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { resources } from '@/api/resources';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/states';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
export default function TutorPage(){const {t}=useTranslation();const id=Number(useParams().id);const query=useQuery({queryKey:['public','tutor',id],queryFn:({signal})=>resources.tutor(id,signal),enabled:Number.isSafeInteger(id)&&id>0});if(!Number.isSafeInteger(id)||id<1)return <div className="page"><EmptyState title={t("Неверный адрес")} description={t("Выберите преподавателя из каталога.")}/></div>;return <div className="page"><Link to="/tutors" className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline">{t("Все репетиторы")}</Link>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:<><div className="flex items-center gap-5"><Avatar name={query.data.name} className="size-20 text-2xl"/><PageHeader title={query.data.name} description={query.data.city||t("Онлайн")}/></div><div className="flex flex-wrap gap-2">{query.data.subjects.map(s=><Badge key={s.id}>{s.name}</Badge>)}</div><Card className="space-y-4"><h2 className="section-title">{t("О преподавателе")}</h2><p className="whitespace-pre-wrap">{query.data.bio||t("Преподаватель пока не добавил описание.")}</p><TutorPrice amount={query.data.hourlyRate}/></Card></>}</div>;}
