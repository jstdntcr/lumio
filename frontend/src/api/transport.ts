import axios from 'axios';
export const apiBase=import.meta.env.VITE_API_BASE || '/api';
export const authTransport=axios.create({baseURL:apiBase,withCredentials:true,timeout:15000,headers:{'Content-Type':'application/json'}});
