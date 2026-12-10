import { api } from './client';
import { write } from './write';

type Participant = { id: number; name: string | null };

export type HomeworkReview = 'accepted' | 'revision';

export interface Homework {
  id: number;
  student: Participant;
  fileName: string;
  feedback: string | null;
  reviewStatus: HomeworkReview | null;
  reviewedAt: string | null;
  createdAt: string;
}

export type Point = [number, number];
export interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

export type BoardItem = { id: number; authorId: number | null } & (
  | { kind: 'stroke'; content: Stroke }
  | { kind: 'image'; content: { x: number; y: number; width: number; height: number } }
);

export type QuizQuestionType = 'single' | 'multiple' | 'text';
export type QuizQuestion = { prompt: string } & (
  | { type: 'text' }
  | { type: 'single'; options: string[]; correct?: number }
  | { type: 'multiple'; options: string[]; correct?: number[] }
);

export type QuizAnswer = number | number[] | string;
export type QuizTextMarks = Record<number, boolean>;

export type QuizSummary = {
  id: number;
  title: string;
  questionCount: number;
  textCount: number;
} & (
  { attemptCount: number; unreviewedCount: number } | { score: number | null; reviewed: boolean }
);

export interface QuizAttempt {
  id: number;
  student: Participant;
  answers: QuizAnswer[];
  textMarks: QuizTextMarks | null;
  score: number;
  feedback: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface Quiz {
  id: number;
  title: string;
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
}

export const workspaceKey = (lessonId: number, panel: 'homework' | 'quizzes' | 'board') =>
  ['private', 'lesson-workspace', lessonId, panel] as const;

export const homeworkUrl = (lessonId: number) => `/lessons/${lessonId}/homework`;
const boardUrl = (lessonId: number) => `/lessons/${lessonId}/board`;
const quizUrl = (lessonId: number) => `/lessons/${lessonId}/quizzes`;
const upload = (url: string, file: File, fields?: Record<string, string>) => {
  const form = new FormData();
  form.set('file', file);

  for (const [name, value] of Object.entries(fields || {})) form.set(name, value);

  return write(() => api.post(url, form, { timeout: 120000 }));
};

export const lessonWorkspace = {
  homework: async (id: number, signal?: AbortSignal) =>
    (await api.get<Homework[]>(homeworkUrl(id), { signal })).data,
  submitHomework: (id: number, file: File) => upload(homeworkUrl(id), file),
  reviewHomework: (id: number, submission: number, status: HomeworkReview, feedback: string) =>
    write(() => api.patch<Homework>(`${homeworkUrl(id)}/${submission}`, { status, feedback })),
  board: async (id: number, signal?: AbortSignal) =>
    (await api.get<BoardItem[]>(boardUrl(id), { signal })).data,
  addStroke: (id: number, stroke: Stroke) =>
    write(() => api.post<BoardItem>(`${boardUrl(id)}/strokes`, stroke)),
  addPhoto: (id: number, file: File, [x, y]: Point) =>
    upload(`${boardUrl(id)}/photos`, file, { x: String(x), y: String(y) }),
  getPhoto: async (id: number, photoId: number, signal: AbortSignal) =>
    (await api.get<Blob>(`${boardUrl(id)}/photos/${photoId}`, { responseType: 'blob', signal }))
      .data,
  removeBoardItem: (id: number, itemId: number) =>
    write(() => api.delete(`${boardUrl(id)}/${itemId}`)),
  quizzes: async (id: number, signal?: AbortSignal) =>
    (await api.get<QuizSummary[]>(quizUrl(id), { signal })).data,
  quiz: async (id: number, quizId: number, signal?: AbortSignal) =>
    (await api.get<Quiz>(`${quizUrl(id)}/${quizId}`, { signal })).data,
  publishQuiz: (id: number, title: string, questions: QuizQuestion[]) =>
    write(() => api.post<{ id: number }>(quizUrl(id), { title, questions })),
  submitQuiz: (id: number, quizId: number, answers: QuizAnswer[]) =>
    write(() => api.post<QuizAttempt>(`${quizUrl(id)}/${quizId}/attempts`, { answers })),
  reviewQuiz: (
    id: number,
    quizId: number,
    attemptId: number,
    feedback: string,
    textMarks: QuizTextMarks
  ) =>
    write(() =>
      api.patch<QuizAttempt>(`${quizUrl(id)}/${quizId}/attempts/${attemptId}`, {
        feedback,
        textMarks,
      })
    ),
};
