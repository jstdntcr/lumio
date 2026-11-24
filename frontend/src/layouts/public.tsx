import { PreferenceControls } from '@/components/preferences';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/store';
export function PublicLayout(){const {t}=useTranslation();const authenticated=useSession(s=>s.status==='authenticated');return <div className="min-h-dvh"><header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-10"><Brand/><PreferenceControls/><nav aria-label={t("Основная навигация")} className="flex items-center gap-2"><Button variant="ghost" asChild><Link to="/tutors">{t("Репетиторы")}</Link></Button><Button variant="secondary" asChild><Link to={authenticated?'/dashboard':'/login'}>{authenticated?t("Мой кабинет"):t("Войти")}</Link></Button></nav></header><main id="main-content" tabIndex={-1}><Outlet/></main><footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted-foreground md:px-10">{t("Lumio · Учиться вместе проще")}</footer></div>;}
