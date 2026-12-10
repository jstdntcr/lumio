export type Role = 'student' | 'tutor' | 'parent' | 'admin';

export type Locale = 'ru' | 'en' | 'be';

export type Currency = 'BYN' | 'USD' | 'RUB' | 'EUR';

export interface User {
  id: number;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: Role;
  locale: Locale;
  currency: Currency;
  mfaEnabled?: boolean;
  mfaRequired?: boolean;
}

export interface Session {
  user: User;
  accessToken: string;
  expiresIn: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Subject {
  id: number;
  name: string;
  iconName: string | null;
}

export interface AdminUser {
  id: number;
  name: string | null;
  email: string;
  role: Role;
  isActive: boolean;
  mfaEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSubject extends Subject {
  description: string | null;
  createdAt: string;
  updatedAt: string;
  usage: {
    tutors: number;
    lessons: number;
    materials: number;
    bookings: number;
  };
}

export interface AdminSubjectDraft {
  name: string;
  description: string | null;
  iconName: string;
  expectedUpdatedAt?: string;
}

export interface AdminStats {
  range: { from: string; to: string; days: number; timeZone: string };
  totals: {
    users: number;
    activeUsers: number;
    blockedUsers: number;
    subjects: number;
    lessons: number;
    pendingBookings: number;
    registrations: number;
    completed: number;
    activeParticipants: number;
  };
  roles: Record<Role, number>;
  lessonStatuses: Record<Lesson['status'], number>;
  series: {
    date: string;
    registrations: number;
    lessons: number;
    done: number;
    cancelled: number;
    participants: number;
  }[];
}

export interface Person {
  id: number;
  name: string;
}

export interface Tutor extends Person {
  bio: string | null;
  city: string | null;
  hourlyRate: number | null;
  rating: number;
  reviewCount: number;
  experienceYears: number | null;
  photoUrl: string | null;
  subjects: Subject[];
}

export interface Lesson {
  id: number;
  topic: string;
  scheduledAt: string;
  durationMinutes: number;
  status: 'planned' | 'done' | 'cancelled';
  tutor: Person | null;
  students: Person[];
  subject: Subject | null;
  notes: string | null;
}

export interface Material {
  uploadedBy?: number | null;
  uploader?: { id: number; name: string | null } | null;
  id: number;
  title: string;
  description: string | null;
  type: 'file' | 'link' | 'video';
  fileUrl: string;
  fileName: string | null;
  fileSize: number | null;
  tutor: Person | null;
  subject: Subject | null;
  lessons: Pick<Lesson, 'id' | 'topic'>[];
}

export interface ApiErrorBody {
  error?: string;
  details?: { field: string; message: string }[];
}

export interface Review {
  authorId: number;
  likes: { userId: number }[];
  replies: ReviewReply[];
  _id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ReviewPage {
  items: Review[];
  nextCursor: string | null;
  rating?: number;
  reviewCount?: number;
}

export interface TutorFilters {
  search?: string;
  city?: string;
  subjectId?: number;
  subjectIds?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort?: string;
  order?: string;
}

export interface TutorOptions {
  cities: string[];
  maxHourlyRate: number;
}

export interface TutorInteraction {
  studentId: number | null;
  canReview: boolean;
  isOwnTutor: boolean;
}

export interface Booking {
  id: number;
  tutorId: number;
  studentId: number;
  subjectId: number | null;
  requestedAt: string;
  message: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  lessonId: number | null;
  tutor: Person | null;
  student?: Person;
  subject: Subject | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingDraft {
  tutorId: number;
  studentId: number;
  subjectId: number;
  requestedAt: string;
  message: string;
}

export type ReviewSort = 'newest' | 'oldest' | 'highest' | 'lowest';

export interface ReviewReply {
  _id: string;
  authorId: number;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
  setupRequired: boolean;
  expiresIn: number;
  returnTo?: string;
}

export interface AuthSession extends Session {
  recoveryCodes?: string[];
  returnTo?: string;
}

export interface PendingRegistration {
  emailVerificationRequired: true;
}

export type AuthResult = AuthSession | MfaChallenge;

export interface AuthConfig {
  googleAvailable: boolean;
  googleStartUrl: string | null;
  mfaRoles: Role[];
}

export interface Registration {
  role: Exclude<Role, 'admin'>;
  name: string;
  email: string;
  password: string;
  locale: Locale;
  currency: Currency;
  city?: string;
  subjectIds?: number[];
  grade?: number;
  goal?: string;
}

export interface StudentProfile extends Person {
  grade: number | null;
  phone?: string | null;
  goal?: string | null;
  userId?: number;
}

export interface OwnTutor extends Tutor {
  phone: string | null;
  userId: number;
  onboardingRequired?: boolean;
}

export interface Profile {
  user: User;
  student: StudentProfile | null;
  tutor: OwnTutor | null;
}

export interface Dashboard {
  tutor: OwnTutor | null;
  children: (StudentProfile & { completedMonth: number })[];
  students: StudentProfile[];
  tutors: (Person & { photoUrl: string | null })[];
  upcoming: Lesson[];
  week: { items: Lesson[]; total: number };
  bookings: Booking[];
  bookingTotal: number;
  stats: {
    completedMonth: number;
    lessonsMonth: number;
    pendingBookings: number;
    students: number;
    rating: number | null;
  };
}

export interface LessonFilters {
  status?: Lesson['status'];
  from?: string;
  to?: string;
  order?: 'ASC' | 'DESC';
  studentId?: number;
  tutorId?: number;
  subjectId?: number;
  withoutSubject?: boolean;
  limit?: number;
}

export interface LessonDraft {
  tutorId: number;
  studentIds: number[];
  subjectId: number | null;
  topic: string;
  scheduledAt: string;
  durationMinutes: number;
  notes: string;
}

export interface MaterialDraft {
  title: string;
  description: string;
  tutorId: number;
  subjectId: number | null;
  lessonIds: number[];
  type: 'link' | 'video';
  fileUrl: string;
}

export interface ChatMessage {
  editedAt?: string | null;
  _id: string;
  lessonId: number;
  senderId: number;
  senderRole: 'student' | 'tutor';
  senderName: string;
  text: string;
  clientMessageId?: string;
  readBy: { userId: number; readAt: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface MessagePage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface RtcConfig {
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
  expiresAt: number;
}

export interface MediaState {
  microphone: boolean;
  camera: boolean;
  sharing: boolean;
}

export interface RoomPeer {
  peerId: string;
  userId: number;
  role: 'student' | 'tutor';
  name: string;
  media?: MediaState;
}

export interface RecordingSegment {
  start: number;
  end: number;
  text: string;
  speaker: string | null;
  uncertain: boolean;
}

export interface LessonRecording {
  sessionId: string;
  status:
    | 'recording'
    | 'interrupted'
    | 'queued'
    | 'processing'
    | 'failed'
    | 'ready'
    | 'empty'
    | 'needs_review';
  locale: Locale;
  speechLanguage?: Locale | 'auto';
  qualityWarnings?: string[];
  incomplete: boolean;
  error: string | null;
  stage?: 'transcription' | 'summary' | null;
  providerStatus?: number | null;
  progress?: { transcribed: number; total: number };
  audioExpired: boolean;
  expiresAt: string;
  createdAt: string;
  chunks: { index: number; offset: number; duration: number }[];
  segments: RecordingSegment[];
  summary: Record<
    'topics' | 'explanations' | 'tasks' | 'questions' | 'agreements' | 'homework',
    { text: string; segmentIds: number[] }[]
  > | null;
}
