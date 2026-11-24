import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, FolderOpen, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/states';
import { useSession } from '@/features/auth/store';
import { login } from '@/features/auth/session';
import { safeReturnPath } from '@/features/auth/guard';
import { errorMessage } from '@/api/client';
export default function LoginPage(){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[pending,setPending]=useState(false),[error,setError]=useState('');
 const status=useSession(s=>s.status);const navigate=useNavigate(),location=useLocation();const destination=safeReturnPath((location.state as {from?:unknown}|null)?.from);
 if(status==='authenticated')return <Navigate to={destination} replace/>;
 async function submit(event:FormEvent){event.preventDefault();if(pending)return;setPending(true);setError('');try{await login(email.trim(),password);navigate(destination,{replace:true});}catch(e){setError(errorMessage(e));}finally{setPending(false);}}
 return <div className="page grid items-start gap-7 md:grid-cols-2"><section className="hidden space-y-7 rounded-[2.5rem] bg-secondary p-10 text-secondary-foreground md:block"><h1 className="text-4xl leading-tight">Всё для занятий — рядом</h1><ul className="space-y-5">{[[CalendarDays,'Расписание без переписок'],[FolderOpen,'Материалы от преподавателя'],[Users,'Индивидуально и в группе']].map(([Icon,label])=>{const I=Icon as typeof CalendarDays;return <li key={String(label)} className="flex gap-3"><I aria-hidden className="size-6 shrink-0"/>{String(label)}</li>;})}</ul></section><Card className="space-y-7"><PageHeader title="С возвращением" description="Войдите, чтобы открыть занятия и материалы."/><form onSubmit={event=>void submit(event)} className="space-y-5" aria-busy={pending}><div className="field"><label className="label" htmlFor="email">Email</label><Input id="email" type="email" autoComplete="username" required value={email} onChange={event=>setEmail(event.target.value)} disabled={pending} aria-describedby={error?'login-error':undefined}/></div><div className="field"><label className="label" htmlFor="password">Пароль</label><Input id="password" type="password" autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)} disabled={pending} aria-describedby={error?'login-error':undefined}/></div>{error&&<p id="login-error" role="alert" className="text-destructive">{error}</p>}<Button type="submit" className="w-full" disabled={pending}>{pending?'Входим…':'Войти'}</Button></form><Link to="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-foreground underline underline-offset-4">На главную</Link></Card></div>;
}
