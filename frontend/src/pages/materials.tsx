import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { downloadMaterial, resources } from '@/api/resources';
import type { Material } from '@/api/types';
import { errorMessage } from '@/api/client';
import { safeExternalUrl } from '@/lib/utils';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
export default function MaterialsPage(){const [pending,setPending]=useState<number|null>(null);const query=useQuery({queryKey:['private','materials'],queryFn:({signal})=>resources.materials(signal)});async function download(m:Material){setPending(m.id);try{await downloadMaterial(m);}catch(error){toast.error(errorMessage(error));}finally{setPending(null);}}return <><PageHeader title="Материалы" description="Файлы и ссылки для ваших занятий."/>{query.isPending?<LoadingState/>:query.isError?<ErrorState retry={()=>void query.refetch()}/>:query.data.length?<div className="grid gap-4 md:grid-cols-2">{query.data.map(m=>{const href=safeExternalUrl(m.fileUrl);return <Card key={m.id} className="flex flex-col gap-4"><span className="grid size-13 place-items-center rounded-2xl bg-background"><FileText aria-hidden/></span><h2 className="section-title">{m.title}</h2><p className="text-sm text-muted-foreground">{[m.subject?.name,m.tutor?.name,m.fileSize!==null?`${new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(m.fileSize/1024)} КБ`:null].filter(Boolean).join(' · ')}</p>{m.description&&<p className="text-muted-foreground">{m.description}</p>}{m.type==='file'?<Button variant="secondary" className="mt-auto self-start" onClick={()=>void download(m)} disabled={pending!==null}><Download/>{pending===m.id?'Скачиваем…':'Скачать'}</Button>:href?<Button variant="secondary" className="mt-auto self-start" asChild><a href={href} target="_blank" rel="noopener noreferrer"><ExternalLink/>Открыть ссылку</a></Button>:<p role="alert" className="text-sm text-destructive">Ссылка недоступна.</p>}</Card>;})}</div>:<EmptyState title="Материалов пока нет" description="Здесь появятся файлы и ссылки, доступные вам на платформе."/>}</>;}
