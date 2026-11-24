import { Link, Outlet } from 'react-router-dom';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/store';
export function PublicLayout(){const authenticated=useSession(s=>s.status==='authenticated');return <div className="min-h-dvh"><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-10"><Brand/><nav aria-label="Основная навигация" className="flex items-center gap-2"><Button variant="ghost" asChild><Link to="/tutors">Репетиторы</Link></Button><Button variant="secondary" asChild><Link to={authenticated?'/dashboard':'/login'}>{authenticated?'Мой кабинет':'Войти'}</Link></Button></nav></header><main id="main-content" tabIndex={-1}><Outlet/></main><footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted-foreground md:px-10">Lumio · Учиться вместе проще</footer></div>;}
