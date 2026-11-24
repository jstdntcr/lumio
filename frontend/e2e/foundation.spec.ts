import { test, expect, type Page } from '@playwright/test';
function fixture(userRole='student',authenticated=false){
 let signedIn=authenticated,failTutors=false;
 const user={id:99,email:'student@example.com',name:'Тестовый ученик',role:userRole,locale:'ru',currency:'BYN',avatarUrl:null};
 const session=()=>({user,accessToken:'test-access-token',expiresIn:900});
 const lesson={id:42,topic:'Групповая математика',scheduledAt:'2026-12-01T12:00:00Z',durationMinutes:60,status:'planned',tutor:{id:1,name:'Тестовый преподаватель'},students:[{id:1,name:'Анна'},{id:2,name:'Борис'}],subject:{id:1,name:'Математика'},notes:null};
 const tutor={id:1,name:'Тестовый преподаватель',bio:'Объясняю математику на понятных примерах.',city:'Минск',hourlyRate:30,rating:0,reviewCount:0,experienceYears:5,subjects:[{id:1,name:'Математика'}]};
 return{setTutorFailure:(v:boolean)=>{failTutors=v;},async install(page:Page){
  await page.route(url=>url.pathname.startsWith('/api/'),async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   const json=(data:unknown,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   if(path==='/api/auth/refresh')return signedIn?json(session()):json({error:'No session'},401);
   if(path==='/api/auth/login'){signedIn=true;return json(session());}
   if(path==='/api/auth/logout'){signedIn=false;return route.fulfill({status:204});}
   if(path==='/api/tutors')return failTutors?json({error:'Unavailable'},503):json({items:[tutor],total:1,limit:12,offset:0});
   if(path==='/api/tutors/1')return json(tutor);
   if(!signedIn||req.headers().authorization!=='Bearer test-access-token')return json({error:'Unauthorized'},401);
   if(path==='/api/lessons')return json({items:[lesson],total:1,limit:12,offset:0});
   if(path==='/api/lessons/42')return json(lesson);
   if(path==='/api/materials')return json([{id:7,title:'Конспект занятия',type:'file',fileUrl:'/api/materials/7/download',fileName:'lesson.pdf',fileSize:42,tutor:lesson.tutor,subject:lesson.subject,lessons:[],description:null}]);
   if(path==='/api/materials/7/download')return route.fulfill({status:200,contentType:'application/pdf',body:Buffer.from('%PDF-1.4\n%%EOF')});
   if(path==='/api/subjects')return json([{id:1,name:'Математика'}]);
   return json({error:'Not found'},404);
  });
 }};
}
test('guest guard, sign in, group participants and role boundary',async({page})=>{
 const data=fixture();await data.install(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/lessons');await expect(page.getByRole('heading',{name:'С возвращением'})).toBeVisible();
 await page.getByLabel('Email',{exact:true}).fill('student@example.com');await page.getByLabel('Пароль',{exact:true}).fill('password123');await page.getByRole('button',{name:'Войти',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Групповая математика'})).toBeVisible();
 await expect(page.getByText('Анна, Борис')).toBeVisible();await page.getByRole('link',{name:'Подробнее'}).click();
 await expect(page.getByRole('heading',{name:'Участники'})).toBeVisible();await expect(page.getByRole('listitem').filter({hasText:'Борис'})).toBeVisible();
 await page.goto('/admin');await expect(page.getByRole('heading',{name:'Нет доступа'})).toBeVisible();expect(errors).toEqual([]);
 expect(await page.evaluate(()=>Object.keys(localStorage))).toEqual([]);
});
test('mobile navigation fits screen, traps focus and closes with Escape',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await fixture('student',true).install(page);await page.goto('/dashboard');
 await expect(page.getByRole('heading',{name:'Здравствуйте, Тестовый ученик'})).toBeVisible();
 await page.getByRole('button',{name:'Открыть навигацию'}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
 await page.keyboard.press('Tab');expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
 await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('catalog retry, detail route and unknown route',async({page})=>{
 const data=fixture();data.setTutorFailure(true);await data.install(page);await page.goto('/tutors');
 await expect(page.getByRole('heading',{name:'Не получилось загрузить'})).toBeVisible();data.setTutorFailure(false);await page.getByRole('button',{name:'Повторить'}).click();
 await expect(page.getByRole('heading',{name:'Тестовый преподаватель'})).toBeVisible();await page.getByRole('link',{name:'О преподавателе'}).click();await expect(page.getByRole('heading',{name:'О преподавателе'})).toBeVisible();
 await page.goto('/missing-page');await expect(page.getByRole('heading',{name:'Страница не найдена'})).toBeVisible();
});
test('protected download and confirmed logout',async({page})=>{
 await fixture('student',true).install(page);await page.goto('/materials');await expect(page.getByRole('heading',{name:'Конспект занятия'})).toBeVisible();
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Скачать',exact:true}).click();expect((await downloaded).suggestedFilename()).toBe('lesson.pdf');
 await page.getByRole('button',{name:'Выйти',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'Выйти',exact:true}).click();
 await expect(page.getByRole('heading',{name:'С возвращением'})).toBeVisible();
});
test('admin route is available to admin',async({page})=>{
 await fixture('admin',true).install(page);await page.goto('/admin');await expect(page.getByRole('heading',{name:'Предметы платформы'})).toBeVisible();await expect(page.getByRole('listitem').filter({hasText:'Математика'})).toBeVisible();
});
