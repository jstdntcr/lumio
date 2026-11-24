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
export default function TutorsPage(){const [offset,setOffset]=useState(0);const query=useQuery({queryKey:['public','tutors',offset],queryFn:({signal})=>resources.tutors(offset,signal)});return <div className="page"><PageHeader title="Репетиторы" description="Познакомьтесь с преподавателями и предметами, которые они ведут."/>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:<>{!query.data.items.length?<EmptyState title="Репетиторов пока нет" description="Здесь появятся преподаватели, доступные на платформе."/>:<div className="grid gap-5 md:grid-cols-2">{query.data.items.map(t=><Card key={t.id} className="flex flex-col gap-4"><div className="flex items-center gap-4"><Avatar name={t.name} className="size-16 text-xl"/><div><h2 className="section-title">{t.name}</h2><p className="text-sm text-muted-foreground">{t.city||'Онлайн'}</p></div></div><div className="flex flex-wrap gap-2">{t.subjects.map(s=><Badge key={s.id}>{s.name}</Badge>)}</div>{t.bio&&<p className="line-clamp-3 text-muted-foreground">{t.bio}</p>}<div className="mt-auto flex flex-wrap items-center justify-between gap-3"><span className="inline-flex items-center gap-2 text-sm"><Star className="size-4" aria-hidden/>{t.reviewCount?`${t.rating.toFixed(1)} · ${t.reviewCount} отзывов`:'Пока без отзывов'}</span><Button variant="secondary" asChild><Link to={`/tutors/${t.id}`}>О преподавателе</Link></Button></div></Card>)}</div>}<Pagination {...query.data} onChange={setOffset}/></>}</div>;}
