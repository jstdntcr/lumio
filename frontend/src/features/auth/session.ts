import axios, { CanceledError } from 'axios';
import type { Session } from '@/api/types';
import { authTransport } from '@/api/transport';
import { queryClient } from '@/lib/query-client';
import { useSession } from './store';
let refreshPromise:Promise<Session>|undefined;
export function refreshSession():Promise<Session>{
  if(useSession.getState().authAction)return Promise.reject(new CanceledError('Authentication action in progress'));
  if(refreshPromise)return refreshPromise;
  const epoch=useSession.getState().epoch;
  const request=authTransport.post<Session>('/auth/refresh',{}).then(({data})=>{
    if(useSession.getState().epoch!==epoch)throw new CanceledError('Session changed');
    useSession.setState({status:'authenticated',accessToken:data.accessToken,user:data.user});
    return data;
  }).catch(error=>{
    if(useSession.getState().epoch===epoch){
      if(axios.isAxiosError(error)&&error.response?.status===401){
        useSession.setState({status:'anonymous',accessToken:null,user:null});
        void queryClient.cancelQueries();queryClient.clear();
      }else if(!useSession.getState().accessToken){useSession.setState({status:'unavailable'});}
    }
    throw error;
  });
  const tracked=request.finally(()=>{if(refreshPromise===tracked)refreshPromise=undefined;});
  refreshPromise=tracked;return tracked;
}
export async function bootstrapSession(){try{await refreshSession();}catch{/* Public pages stay usable when the API is offline. */}}
export async function login(email:string,password:string){
  const epoch=useSession.getState().epoch+1;
  useSession.setState({epoch,authAction:true});await queryClient.cancelQueries();queryClient.clear();
  await refreshPromise?.catch(()=>{});
  try {
    const {data}=await authTransport.post<Session>('/auth/login',{email,password});
    if(useSession.getState().epoch!==epoch)throw new CanceledError('Session changed');
    useSession.setState({status:'authenticated',accessToken:data.accessToken,user:data.user});
  } catch(error) {
    if(useSession.getState().epoch===epoch)useSession.setState({status:axios.isAxiosError(error)&&!error.response?'unavailable':'anonymous',accessToken:null,user:null});
    throw error;
  } finally { if(useSession.getState().epoch===epoch)useSession.setState({authAction:false}); }
}
export async function logout(){
  const epoch=useSession.getState().epoch+1;
  useSession.setState({epoch,authAction:true});await queryClient.cancelQueries();queryClient.clear();
  // Keep the current UI if the server cannot confirm logout, so the user can retry.
  try {
    await refreshPromise?.catch(()=>{});
    await authTransport.post('/auth/logout',{});
    if(useSession.getState().epoch===epoch){useSession.setState({status:'anonymous',accessToken:null,user:null});queryClient.clear();}
  } finally { if(useSession.getState().epoch===epoch)useSession.setState({authAction:false}); }
}
