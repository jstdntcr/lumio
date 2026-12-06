import { api } from './client';
import { write } from './write';
import type { LessonRecording, Locale } from './types';

export const recordingResources = {
  recording: async (id: number, signal?: AbortSignal) =>
    (
      await api.get<{ configured: boolean; recording: LessonRecording | null }>(
        `/lessons/${id}/assistant`,
        { signal }
      )
    ).data,
  startRecording: (id: number, locale: Locale, speechLanguage: Locale | 'auto' = 'auto') =>
    write(() =>
      api.post<LessonRecording>(`/lessons/${id}/assistant`, {
        locale,
        speechLanguage,
      })
    ),
  recordingHeartbeat: (id: number, sessionId: string) =>
    write(() => api.post(`/lessons/${id}/assistant/heartbeat`, {}, { params: { sessionId } })),
  recordingChunk: (
    id: number,
    sessionId: string,
    index: number,
    audio: Blob,
    offset: number,
    duration: number
  ) =>
    write(() =>
      api.put(`/lessons/${id}/assistant/chunks/${index}`, audio, {
        headers: { 'Content-Type': audio.type },
        params: { sessionId, offset, duration },
        timeout: 60000,
      })
    ),
  finishRecording: (id: number, sessionId: string, expectedChunks: number, incomplete: boolean) =>
    write(() =>
      api.post<LessonRecording>(
        `/lessons/${id}/assistant/finish`,
        { expectedChunks, incomplete },
        { params: { sessionId } }
      )
    ),
  retryRecording: (id: number, sessionId: string, speechLanguage?: Locale | 'auto') =>
    write(() =>
      api.post(`/lessons/${id}/assistant/retry`, speechLanguage ? { speechLanguage } : {}, {
        params: { sessionId },
      })
    ),
  deleteRecording: (id: number) => write(() => api.delete(`/lessons/${id}/assistant`)),
};

export async function recordingAudio(id: number, index: number) {
  const { data } = await api.get<Blob>(`/lessons/${id}/assistant/audio/${index}`, {
    responseType: 'blob',
    timeout: 60000,
  });

  return URL.createObjectURL(data);
}
