import { api } from './client';
import type { Lesson, Material, Page, Subject, Tutor, TutorFilters, ReviewPage } from './types';
export const resources={
  tutors:async(offset=0,signal?:AbortSignal,filters:TutorFilters={})=>(await api.get<Page<Tutor>>('/tutors',{params:{limit:12,offset,...filters},signal})).data,
  featuredTutors:async(signal?:AbortSignal)=>(await api.get<Page<Tutor>>('/tutors',{params:{limit:4,offset:0,sort:'rating',order:'DESC'},signal})).data,
  reviews:async(id:number,limit=3,signal?:AbortSignal)=>(await api.get<ReviewPage>(`/tutors/${id}/reviews`,{params:{limit},signal})).data,
  tutor:async(id:number,signal?:AbortSignal)=>(await api.get<Tutor>(`/tutors/${id}`,{signal})).data,
  lessons:async(offset=0,signal?:AbortSignal)=>(await api.get<Page<Lesson>>('/lessons',{params:{limit:12,offset},signal})).data,
  lesson:async(id:number,signal?:AbortSignal)=>(await api.get<Lesson>(`/lessons/${id}`,{signal})).data,
  materials:async(signal?:AbortSignal)=>(await api.get<Material[]>('/materials',{signal})).data,
  subjects:async(signal?:AbortSignal)=>(await api.get<Subject[]>('/subjects',{signal})).data,
};
export async function downloadMaterial(material:Material){
  const {data}=await api.get<Blob>(`/materials/${material.id}/download`,{responseType:'blob',timeout:120000});
  const url=URL.createObjectURL(data);const link=document.createElement('a');
  link.href=url;link.download=material.fileName||material.title;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
