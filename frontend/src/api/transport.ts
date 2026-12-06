import axios from 'axios';
import { ensureTabIdentity } from '@/features/auth/tab-identity';

export const apiBase = import.meta.env.VITE_API_BASE || '/api';

export const authTransport = axios.create({
  baseURL: apiBase,
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

authTransport.interceptors.request.use(async (config) => {
  config.headers.set('X-Lumio-Tab', await ensureTabIdentity());

  return config;
});
