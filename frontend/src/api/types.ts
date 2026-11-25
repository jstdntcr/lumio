export type Role = 'student' | 'tutor' | 'parent' | 'admin';
export type Locale = 'ru' | 'en' | 'be';
export type Currency = 'BYN' | 'USD' | 'RUB' | 'EUR';
export interface User { id: number; email: string; name: string | null; avatarUrl: string | null; role: Role; locale: Locale; currency: Currency }
export interface Session { user: User; accessToken: string; expiresIn: number }
export interface Page<T> { items: T[]; total: number; limit: number; offset: number }
export interface Subject { id: number; name: string; iconName: string | null }
export interface Person { id: number; name: string }
export interface Tutor extends Person { bio: string | null; city: string | null; hourlyRate: number | null; rating: number; reviewCount: number; experienceYears: number | null; photoUrl: string | null; subjects: Subject[] }
export interface Lesson { id: number; topic: string; scheduledAt: string; durationMinutes: number; status: 'planned' | 'done' | 'cancelled'; tutor: Person | null; students: Person[]; subject: Subject | null; notes: string | null }
export interface Material { id: number; title: string; description: string | null; type: 'file' | 'link' | 'video'; fileUrl: string; fileName: string | null; fileSize: number | null; tutor: Person | null; subject: Subject | null; lessons: Pick<Lesson, 'id' | 'topic'>[] }
export interface ApiErrorBody { error?: string; details?: { field: string; message: string }[] }

export interface Review { _id:string; authorName:string; rating:number; comment:string; createdAt:string }
export interface ReviewPage { items:Review[]; nextCursor:string|null }
export interface TutorFilters { search?:string; city?:string; subjectId?:number }
