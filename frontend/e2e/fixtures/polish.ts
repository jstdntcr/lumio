import { expect, type Page } from '@playwright/test';

type Role = 'student' | 'tutor' | 'parent' | 'admin';

export async function install(page: Page, role?: Role, locale = 'ru') {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  const user = {
    id: 99,
    name: 'Тестовый пользователь',
    email: 'demo@example.com',
    role,
    locale,
    currency: 'BYN',
    avatarUrl: null,
    mfaEnabled: true,
  };
  const subjects = [
    { id: 1, name: 'Математика', iconName: 'calculator' },
    { id: 2, name: 'Программирование', iconName: 'code' },
  ];
  const tutor = {
    id: 1,
    name: 'Анна Петрова',
    city: 'Минск',
    bio: 'Учимся понимать сложное.',
    hourlyRate: 30,
    rating: 4.5,
    reviewCount: 2,
    experienceYears: 5,
    photoUrl: null,
    subjects,
    phone: null,
    onboardingRequired: false,
  };
  const lesson = {
    id: 42,
    topic: 'Групповая математика',
    scheduledAt: '2026-12-01T12:00:00Z',
    durationMinutes: 60,
    status: 'done',
    tutor,
    students: [
      { id: 1, name: 'Анна' },
      { id: 2, name: 'Борис' },
    ],
    subject: subjects[0],
    notes: null,
  };
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
      if (path === '/api/auth/refresh')
        return role
          ? json({ user, accessToken: 'polish-test', expiresIn: 900 })
          : json({ error: 'No session' }, 401);
      if (path === '/api/auth/config')
        return json({ googleAvailable: false, mfaRoles: ['admin', 'tutor'] });
      if (path === '/api/subjects') return json(subjects);
      if (path === '/api/tutors/options') return json({ cities: ['Минск'], maxHourlyRate: 100 });
      if (path === '/api/tutors') return json({ items: [tutor], total: 1, offset: 0, limit: 12 });
      if (path === '/api/tutors/1') return json(tutor);
      if (path === '/api/tutors/1/interaction')
        return json({ studentId: 1, canReview: false, isOwnTutor: role === 'tutor' });
      if (path === '/api/tutors/1/reviews/mine') return json(null);
      if (path === '/api/tutors/1/reviews')
        return json({ items: [], nextCursor: null, rating: 4.5, reviewCount: 2 });
      if (path === '/api/profile' && route.request().method() === 'PATCH') {
        Object.assign(user, route.request().postDataJSON());
        return json(user);
      }
      if (path === '/api/profile')
        return json({
          user,
          student:
            role === 'student'
              ? { id: 1, userId: 99, name: user.name, grade: 9, goal: null, phone: null }
              : null,
          tutor: role === 'tutor' ? { ...tutor, userId: 99 } : null,
        });
      if (path === '/api/dashboard')
        return json({
          tutor: role === 'tutor' ? tutor : null,
          children: role === 'parent' ? [{ id: 1, name: 'Анна', grade: 9, completedMonth: 1 }] : [],
          students: lesson.students,
          tutors: [tutor],
          upcoming: [],
          week: { items: [lesson], total: 1 },
          bookings: [],
          bookingTotal: 0,
          stats: {
            completedMonth: 1,
            lessonsMonth: 1,
            pendingBookings: 0,
            students: 2,
            rating: 4.5,
          },
        });
      if (path === '/api/bookings' || path === '/api/materials') return json([]);
      if (path === '/api/lessons') return json({ items: [lesson], total: 1, offset: 0, limit: 12 });
      if (path === '/api/lessons/42') return json(lesson);
      if (path === '/api/lessons/42/assistant') return json({ configured: false, recording: null });
      if (path === '/api/lessons/42/messages') return json({ items: [], nextCursor: null });
      if (/^\/api\/lessons\/42\/(board|homework|quizzes)$/.test(path)) return json([]);
      if (path === '/api/admin/stats')
        return json({
          range: { from: '2026-12-01', to: '2026-12-06', days: 7, timeZone: 'UTC' },
          totals: {
            users: 3,
            activeUsers: 3,
            blockedUsers: 0,
            subjects: 2,
            lessons: 1,
            pendingBookings: 0,
            registrations: 3,
            completed: 1,
            activeParticipants: 3,
          },
          roles: { student: 2, tutor: 1, parent: 0, admin: 1 },
          lessonStatuses: { planned: 0, done: 1, cancelled: 0 },
          series: [
            {
              date: '2026-12-01',
              registrations: 3,
              lessons: 1,
              done: 1,
              cancelled: 0,
              participants: 3,
            },
          ],
        });
      if (path.startsWith('/api/admin/'))
        return json({ items: [], total: 0, offset: 0, limit: 20 });
      return json({ error: 'Not found' }, 404);
    }
  );
}

export async function ready(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}
