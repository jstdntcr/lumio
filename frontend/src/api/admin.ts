import { api } from './client';
import { write } from './write';
import type {
  AdminUser,
  AdminSubject,
  AdminStats,
  AdminSubjectDraft,
  Page,
  User,
  Lesson,
} from './types';

export const adminResources = {
  retryAdminNotification: (id: number) =>
    write(() => api.post(`/admin/notifications/${id}/retry`, {})),
  exportAdminStats: async (days: number, format: 'csv' | 'json') =>
    (await api.get<Blob>('/admin/stats/export', { params: { days, format }, responseType: 'blob' }))
      .data,
  adminEntities: async (params: Record<string, string>, signal?: AbortSignal) =>
    (
      await api.get<
        Page<Record<string, unknown>> & {
          columns: string[];
          filters: string[];
          options?: Record<string, string[]>;
        }
      >('/admin/entities', { params, signal })
    ).data,
  adminUsers: async (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    (await api.get<Page<AdminUser>>('/admin/users', { params, signal })).data,
  updateAdminUser: (
    id: number,
    body: {
      name: string;
      role: User['role'];
      isActive: boolean;
      expectedUpdatedAt: string;
    }
  ) => write(() => api.patch<AdminUser>(`/admin/users/${id}`, body)),
  adminSubjects: async (
    params: Record<string, string | number | undefined>,
    signal?: AbortSignal
  ) => (await api.get<Page<AdminSubject>>('/admin/subjects', { params, signal })).data,
  saveAdminSubject: (id: number | undefined, body: AdminSubjectDraft) =>
    write(() =>
      id
        ? api.patch<AdminSubject>(`/admin/subjects/${id}`, body)
        : api.post<AdminSubject>('/admin/subjects', body)
    ),
  deleteAdminSubject: (id: number) =>
    write(() => api.delete(`/admin/subjects/${id}`, { data: {} })),
  adminLessons: async (params: Record<string, string | number | undefined>, signal?: AbortSignal) =>
    (await api.get<Page<Lesson>>('/admin/lessons', { params, signal })).data,
  adminLessonStatus: (lesson: Lesson, status: Lesson['status']) =>
    write(() =>
      api.patch(`/admin/lessons/${lesson.id}/status`, {
        status,
        expectedStatus: lesson.status,
      })
    ),
  adminStats: async (days: number, signal?: AbortSignal) =>
    (await api.get<AdminStats>('/admin/stats', { params: { days }, signal })).data,
};
