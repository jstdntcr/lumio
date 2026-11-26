import { CanceledError } from 'axios';
import { useSession } from '@/features/auth/store';
import { api } from './client';
import type { Lesson, Material, Page, Subject, Tutor, TutorFilters, ReviewPage, Review, ReviewSort, TutorOptions, TutorInteraction, Booking, BookingDraft } from './types';
async function write<T>(operation:()=>Promise<{data:T}>){
  const epoch=useSession.getState().epoch;const {data}=await operation();
  if(useSession.getState().epoch!==epoch)throw new CanceledError('Session changed');
  return data;
}
export const resources={
  tutorOptions:async(signal?:AbortSignal)=>(await api.get<TutorOptions>('/tutors/options',{signal})).data,
  interaction:async(id:number,signal?:AbortSignal)=>(await api.get<TutorInteraction>(`/tutors/${id}/interaction`,{signal})).data,
  ownReview:async(id:number,signal?:AbortSignal)=>(await api.get<Review|null>(`/tutors/${id}/reviews/mine`,{signal})).data,
  createBooking:(draft:BookingDraft)=>write(()=>api.post<Booking>('/bookings',draft)),
  createReview:(id:number,draft:{rating:number;comment:string})=>write(()=>api.post<Review>(`/tutors/${id}/reviews`,draft)),
  updateReview:(id:string,draft:{rating:number;comment:string})=>write(()=>api.patch<Review>(`/reviews/${id}`,draft)),
  deleteReview:(id:string)=>write(()=>api.delete(`/reviews/${id}`)),
  likeReview:(id:string,liked:boolean)=>write(()=>api.request<Review>({url:`/reviews/${id}/like`,method:liked?'DELETE':'PUT'})),
  replyReview:(id:string,text:string)=>write(()=>api.post<Review>(`/reviews/${id}/replies`,{text})),
  deleteReply:(id:string,replyId:string)=>write(()=>api.delete(`/reviews/${id}/replies/${replyId}`)),
  tutors:async(offset=0,signal?:AbortSignal,filters:TutorFilters={})=>(await api.get<Page<Tutor>>('/tutors',{params:{limit:12,offset,...filters},signal})).data,
  featuredTutors:async(signal?:AbortSignal)=>(await api.get<Page<Tutor>>('/tutors',{params:{limit:4,offset:0,sort:'rating',order:'DESC'},signal})).data,
  reviews:async(id:number,limit=3,signal?:AbortSignal,before?:string,sort:ReviewSort='newest')=>(await api.get<ReviewPage>(`/tutors/${id}/reviews`,{params:{limit,before,sort},signal})).data,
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
