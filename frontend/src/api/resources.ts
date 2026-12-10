import { api } from './client';
import type {
  Lesson,
  Material,
  Page,
  Subject,
  Tutor,
  TutorFilters,
  ReviewPage,
  Review,
  ReviewSort,
  TutorOptions,
  TutorInteraction,
  Booking,
  BookingDraft,
  Dashboard,
  Profile,
  User,
  LessonFilters,
  LessonDraft,
  MaterialDraft,
  MessagePage,
  ChatMessage,
  RtcConfig,
} from './types';
import { adminResources } from './admin';
import { recordingResources } from './recordings';
import { write } from './write';

export { recordingAudio } from './recordings';

export const resources = {
  uploadAvatar: (body: FormData) =>
    write(() => api.post<User>('/profile/avatar', body, { timeout: 60000 })),
  deleteAvatar: () => write(() => api.delete<User>('/profile/avatar', { data: {} })),
  ...adminResources,
  ...recordingResources,
  rtcConfig: async (id: number, signal?: AbortSignal) =>
    (await api.get<RtcConfig>(`/lessons/${id}/rtc-config`, { signal })).data,
  messages: async (id: number, signal?: AbortSignal, before?: string) =>
    (
      await api.get<MessagePage>(`/lessons/${id}/messages`, {
        params: { limit: 50, before },
        signal,
      })
    ).data,
  sendMessage: (id: number, text: string, clientMessageId: string) =>
    write(() =>
      api.post<ChatMessage>(`/lessons/${id}/messages`, {
        text,
        clientMessageId,
      })
    ),
  editMessage: (lessonId: number, messageId: string, text: string, expectedText: string) =>
    write(() =>
      api.patch<ChatMessage>(`/lessons/${lessonId}/messages/${messageId}`, { text, expectedText })
    ),
  readMessage: (id: number, messageId: string) =>
    write(() => api.put<ChatMessage>(`/lessons/${id}/messages/${messageId}/read`, {})),
  dashboard: async (params: Record<string, string>, signal?: AbortSignal) =>
    (await api.get<Dashboard>('/dashboard', { params, signal })).data,
  profile: async (signal?: AbortSignal) => (await api.get<Profile>('/profile', { signal })).data,
  updateProfile: (body: unknown) => write(() => api.patch<User>('/profile', body)),
  createLesson: (body: LessonDraft) => write(() => api.post<Lesson>('/lessons', body)),
  updateLesson: (id: number, body: Omit<LessonDraft, 'tutorId'>) =>
    write(() => api.put<Lesson>(`/lessons/${id}`, body)),
  lessonStatus: (id: number, status: Lesson['status']) =>
    write(() => api.patch(`/lessons/${id}/status`, { status })),
  bookings: async (signal?: AbortSignal) =>
    (await api.get<Booking[]>('/bookings', { signal })).data,
  bookingStatus: (
    id: number,
    body: {
      status: 'accepted' | 'rejected';
      topic?: string;
      scheduledAt?: string;
      durationMinutes?: number;
      lessonId?: number;
    }
  ) => write(() => api.patch(`/bookings/${id}/status`, body)),
  createMaterial: (body: MaterialDraft) => write(() => api.post<Material>('/materials', body)),
  uploadMaterial: (body: FormData) =>
    write(() => api.post<Material>('/materials/upload', body, { timeout: 120000 })),
  updateMaterial: (id: number, body: { lessonIds: number[] }) =>
    write(() => api.put<Material>(`/materials/${id}`, body)),
  deleteMaterial: (id: number) => write(() => api.delete(`/materials/${id}`)),
  tutorOptions: async (signal?: AbortSignal) =>
    (await api.get<TutorOptions>('/tutors/options', { signal })).data,
  interaction: async (id: number, signal?: AbortSignal) =>
    (await api.get<TutorInteraction>(`/tutors/${id}/interaction`, { signal })).data,
  ownReview: async (id: number, signal?: AbortSignal) =>
    (await api.get<Review | null>(`/tutors/${id}/reviews/mine`, { signal })).data,
  createBooking: (draft: BookingDraft) => write(() => api.post<Booking>('/bookings', draft)),
  createReview: (id: number, draft: { rating: number; comment: string }) =>
    write(() => api.post<Review>(`/tutors/${id}/reviews`, draft)),
  updateReview: (id: string, draft: { rating: number; comment: string }) =>
    write(() => api.patch<Review>(`/reviews/${id}`, draft)),
  deleteReview: (id: string) => write(() => api.delete(`/reviews/${id}`)),
  likeReview: (id: string, liked: boolean) =>
    write(() =>
      api.request<Review>({
        url: `/reviews/${id}/like`,
        method: liked ? 'DELETE' : 'PUT',
      })
    ),
  replyReview: (id: string, text: string) =>
    write(() => api.post<Review>(`/reviews/${id}/replies`, { text })),
  deleteReply: (id: string, replyId: string) =>
    write(() => api.delete(`/reviews/${id}/replies/${replyId}`)),
  tutors: async (offset = 0, signal?: AbortSignal, filters: TutorFilters = {}) =>
    (
      await api.get<Page<Tutor>>('/tutors', {
        params: { limit: 12, offset, ...filters },
        signal,
      })
    ).data,
  featuredTutors: async (signal?: AbortSignal) =>
    (
      await api.get<Page<Tutor>>('/tutors', {
        params: { limit: 4, offset: 0, sort: 'rating', order: 'DESC' },
        signal,
      })
    ).data,
  reviews: async (
    id: number,
    limit = 3,
    signal?: AbortSignal,
    before?: string,
    sort: ReviewSort = 'newest'
  ) =>
    (
      await api.get<ReviewPage>(`/tutors/${id}/reviews`, {
        params: { limit, before, sort },
        signal,
      })
    ).data,
  tutor: async (id: number, signal?: AbortSignal) =>
    (await api.get<Tutor>(`/tutors/${id}`, { signal })).data,
  lessons: async (offset = 0, signal?: AbortSignal, filters: LessonFilters = {}) =>
    (
      await api.get<Page<Lesson>>('/lessons', {
        params: { limit: 12, offset, ...filters },
        signal,
      })
    ).data,
  lesson: async (id: number, signal?: AbortSignal) =>
    (await api.get<Lesson>(`/lessons/${id}`, { signal })).data,
  materials: async (signal?: AbortSignal, filters: { lessonId?: number } = {}) =>
    (await api.get<Material[]>('/materials', { params: filters, signal })).data,
  subjects: async (signal?: AbortSignal) =>
    (await api.get<Subject[]>('/subjects', { signal })).data,
};

export async function downloadMaterial(material: Material) {
  await downloadFile(`/materials/${material.id}/download`, material.fileName || material.title);
}

export async function downloadFile(path: string, name: string) {
  const { data } = await api.get<Blob>(path, {
    responseType: 'blob',
    timeout: 120000,
  });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');

  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
