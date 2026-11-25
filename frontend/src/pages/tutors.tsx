import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { resources } from '@/api/resources';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { TutorCard } from '@/components/tutor-card';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/pagination';
export default function TutorsPage(){
  const {t}=useTranslation();const [params,setParams]=useSearchParams();
  const rawOffset=Number(params.get('offset')||0),rawSubject=Number(params.get('subjectId'));
  const offset=Number.isSafeInteger(rawOffset)&&rawOffset>=0?rawOffset:0;
  const filters={search:params.get('search')?.trim()||undefined,city:params.get('city')?.trim()||undefined,subjectId:Number.isSafeInteger(rawSubject)&&rawSubject>0?rawSubject:undefined};
  const filtered=!!(filters.search||filters.city||filters.subjectId);
  const query=useQuery({queryKey:['public','tutors',offset,filters],queryFn:({signal})=>resources.tutors(offset,signal,filters)});
  function changeOffset(value:number){const next=new URLSearchParams(params);if(value)next.set('offset',String(value));else next.delete('offset');setParams(next);}
  return <div className="page"><PageHeader title={t('Репетиторы')} description={t('Познакомьтесь с преподавателями и предметами, которые они ведут.')}/>
    {filtered&&<div className="flex flex-wrap items-center gap-3 rounded-3xl bg-card p-4"><p className="min-w-0 flex-1 break-words text-sm">{t('landing.catalog.filtered')}{filters.search&&` · ${filters.search}`}{filters.city&&` · ${filters.city}`}</p><Button variant="secondary" size="sm" onClick={()=>setParams({})}>{t('landing.catalog.reset')}</Button></div>}
    {query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:<>
      {!query.data.items.length?<EmptyState title={t(filtered?'landing.catalog.empty':'Репетиторов пока нет')} description={t(filtered?'landing.catalog.emptyDescription':'Здесь появятся преподаватели, доступные на платформе.')}/>:<div className="grid gap-5 md:grid-cols-2">{query.data.items.map(tutor=><TutorCard key={tutor.id} tutor={tutor}/>)}</div>}
      <Pagination {...query.data} onChange={changeOffset}/>
    </>}
  </div>;
}
