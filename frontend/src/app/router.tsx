import { t } from '@/i18n';
import { useTranslation } from 'react-i18next';
import { Component, lazy, Suspense, useEffect, type ReactNode, type ComponentType } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { PageTransition } from '@/components/page-transition';
import { RequireSession } from '@/features/auth/guard';
import { PublicLayout } from '@/layouts/public';
const CabinetLayout=lazy(()=>import('@/layouts/cabinet').then(module=>({default:module.CabinetLayout})));
import { LoadingState } from '@/components/states';
import { Button } from '@/components/ui/button';
const Home=lazy(()=>import('@/pages/home')),Login=lazy(()=>import('@/pages/login')),Tutors=lazy(()=>import('@/pages/tutors')),Tutor=lazy(()=>import('@/pages/tutor')),Dashboard=lazy(()=>import('@/pages/dashboard')),Lessons=lazy(()=>import('@/pages/lessons')),Lesson=lazy(()=>import('@/pages/lesson')),Materials=lazy(()=>import('@/pages/materials')),Profile=lazy(()=>import('@/pages/profile')),Admin=lazy(()=>import('@/pages/admin')),NotFound=lazy(()=>import('@/pages/not-found')),Forbidden=lazy(()=>import('@/pages/forbidden'));
const Bookings=lazy(()=>import('@/pages/bookings'));
const Register=lazy(()=>import('@/pages/register')),AuthCallback=lazy(()=>import('@/pages/auth-callback'));
const UiPreview=import.meta.env.DEV?lazy(()=>import('@/pages/ui-preview')):()=>null;
function RouteEffects(){
 const {i18n}=useTranslation();const {pathname,hash,key}=useLocation();const anchorKey=hash?key:'';
 useEffect(()=>{document.title=t("Lumio — занятия с репетитором");},[pathname,i18n.resolvedLanguage]);
 useEffect(()=>{
  let frame:number|undefined,observer:MutationObserver|undefined;
  function scrollToTarget(){
   const target=hash?document.getElementById(hash.slice(1)):null;
   if(hash&&!target)return false;
   observer?.disconnect();
   frame=requestAnimationFrame(()=>{
    if(target){target.scrollIntoView({block:'start'});target.focus({preventScroll:true});}
    else{window.scrollTo(0,0);document.getElementById('main-content')?.focus({preventScroll:true});}
   });return true;
  }
  // A cross-page anchor can precede the lazy-loaded landing section.
  if(!scrollToTarget()){
   observer=new MutationObserver(()=>{scrollToTarget();});
   observer.observe(document.getElementById('root')!,{childList:true,subtree:true});
  }
  return()=>{if(frame!==undefined)cancelAnimationFrame(frame);observer?.disconnect();};
 },[pathname,hash,anchorKey]);return null;
}
const page=(Page:ComponentType)=><Suspense fallback={<div className="page"><LoadingState/></div>}><PageTransition><Page/></PageTransition></Suspense>;
class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return{failed:true};}
 render(){return this.state.failed?<main className="page space-y-5"><h1 className="text-3xl font-serif">{t("Не удалось открыть страницу")}</h1><p>{t("Обновите страницу, чтобы продолжить.")}</p><Button onClick={()=>window.location.reload()}>{t("Обновить")}</Button></main>:this.props.children;}
}
export function AppRouter(){useTranslation();return <AppErrorBoundary><BrowserRouter useTransitions={false}><a href="#main-content" className="sr-only fixed top-2 left-2 z-50 rounded-full bg-background p-4 focus:not-sr-only">{t("К содержимому")}</a><RouteEffects/><Routes><Route element={<PublicLayout/>}><Route index element={page(Home)}/><Route path="login" element={page(Login)}/><Route path="register" element={page(Register)}/><Route path="auth/callback" element={page(AuthCallback)}/><Route path="tutors" element={page(Tutors)}/><Route path="tutors/:id" element={page(Tutor)}/><Route path="forbidden" element={page(Forbidden)}/>{import.meta.env.DEV&&<Route path="dev/ui" element={page(UiPreview)}/>}<Route path="*" element={page(NotFound)}/></Route><Route element={<RequireSession/>}><Route element={<Suspense fallback={<div className="page"><LoadingState/></div>}><CabinetLayout/></Suspense>}><Route path="dashboard" element={page(Dashboard)}/><Route path="lessons" element={page(Lessons)}/><Route path="bookings" element={page(Bookings)}/><Route path="lessons/:id" element={page(Lesson)}/><Route path="materials" element={page(Materials)}/><Route path="profile" element={page(Profile)}/><Route element={<RequireSession roles={['admin']}/>}><Route path="admin" element={page(Admin)}/><Route path="admin/:section" element={page(Admin)}/></Route></Route></Route></Routes></BrowserRouter></AppErrorBoundary>;}
