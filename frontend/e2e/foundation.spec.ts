import { chooseOption } from './controls';
import { test, expect, type Page } from '@playwright/test';

test('LAN HTTP compatibility keeps sign-in and tab identity when secure-context APIs are unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  });
  await fixture().install(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/lessons');
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
  const id = await page.evaluate(() => sessionStorage.getItem('lumio_tab_id'));
  expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  await page.getByLabel('Email', { exact: true }).fill('student@example.com');
  await page.getByLabel('Пароль', { exact: true }).fill('password123');
  const login = page.waitForRequest(
    (request) => new URL(request.url()).pathname === '/api/auth/login'
  );
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  expect((await login).headers()['x-lumio-tab']).toBe(id);
  await expect(page.getByRole('heading', { name: 'Групповая математика' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Групповая математика' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('lumio_tab_id'))).toBe(id);
  expect(errors).toEqual([]);
});

function fixture(
  userRole = 'student',
  authenticated = false,
  preferences = { locale: 'ru', currency: 'BYN' }
) {
  let signedIn = authenticated;
  let failTutors = false;
  let failProfile = false;
  const user = {
    id: 99,
    email: 'student@example.com',
    name: 'Тестовый ученик',
    role: userRole,
    ...preferences,
    avatarUrl: null,
  };
  const session = () => ({
    user,
    accessToken: 'test-access-token',
    expiresIn: 900,
  });
  const lesson = {
    id: 42,
    topic: 'Групповая математика',
    scheduledAt: '2026-12-01T12:00:00Z',
    durationMinutes: 60,
    status: 'planned',
    tutor: { id: 1, name: 'Тестовый преподаватель' },
    students: [
      { id: 1, name: 'Анна' },
      { id: 2, name: 'Борис' },
    ],
    subject: { id: 1, name: 'Математика' },
    notes: null,
  };
  const tutor = {
    id: 1,
    name: 'Тестовый преподаватель',
    bio: 'Объясняю математику на понятных примерах.',
    city: 'Минск',
    hourlyRate: 30,
    rating: 4.5,
    reviewCount: 2,
    experienceYears: 5,
    subjects: [{ id: 1, name: 'Математика' }],
  };

  return {
    setProfileFailure: (v: boolean) => {
      failProfile = v;
    },
    setTutorFailure: (v: boolean) => {
      failTutors = v;
    },
    async install(page: Page) {
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const req = route.request();
          const path = new URL(req.url()).pathname;
          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });

          if (path === '/api/auth/refresh')
            return signedIn ? json(session()) : json({ error: 'No session' }, 401);

          if (path === '/api/auth/login') {
            signedIn = true;

            return json(session());
          }

          if (path === '/api/auth/logout') {
            signedIn = false;

            return route.fulfill({ status: 204 });
          }

          if (path === '/api/tutors/options') return json({ cities: ['Минск'], maxHourlyRate: 30 });

          if (path === '/api/tutors')
            return failTutors
              ? json({ error: 'Unavailable' }, 503)
              : json({ items: [tutor], total: 1, limit: 12, offset: 0 });

          if (path === '/api/tutors/1') return json(tutor);

          if (path === '/api/subjects')
            return json([{ id: 1, name: 'Математика', iconName: 'calculator' }]);

          if (path === '/api/tutors/1/reviews') return json({ items: [], nextCursor: null });

          if (!signedIn || req.headers().authorization !== 'Bearer test-access-token')
            return json({ error: 'Unauthorized' }, 401);

          if (path === '/api/profile' && req.method() === 'GET')
            return json({
              user,
              student:
                userRole === 'student'
                  ? {
                      id: 1,
                      name: user.name,
                      grade: null,
                      goal: null,
                      phone: null,
                    }
                  : null,
              tutor: userRole === 'tutor' ? { ...tutor, userId: user.id, phone: null } : null,
            });

          if (path === '/api/dashboard')
            return json({
              tutor: userRole === 'tutor' ? { ...tutor, userId: user.id, phone: null } : null,
              children:
                userRole === 'parent' ? [{ id: 1, name: 'Анна', grade: 9, completedMonth: 0 }] : [],
              students: [
                { id: 1, name: 'Анна' },
                { id: 2, name: 'Борис' },
              ],
              tutors: [tutor],
              upcoming: [lesson],
              week: { items: [], total: 0 },
              bookings: [],
              bookingTotal: 0,
              stats: {
                completedMonth: 0,
                lessonsMonth: 1,
                pendingBookings: 0,
                students: 2,
                rating: 4.5,
              },
            });

          if (path === '/api/profile' && req.method() === 'PATCH') {
            if (failProfile) return json({ error: 'Unavailable' }, 503);

            Object.assign(user, req.postDataJSON());

            return json(user);
          }

          if (path === '/api/tutors/1/interaction')
            return json({
              studentId: userRole === 'student' ? 1 : null,
              canReview: false,
              isOwnTutor: userRole === 'tutor',
            });

          if (path === '/api/tutors/1/reviews/mine') return json(null);

          if (path === '/api/lessons')
            return json({ items: [lesson], total: 1, limit: 12, offset: 0 });

          if (path === '/api/admin/subjects')
            return json({
              items: [
                {
                  id: 1,
                  name: 'Математика',
                  description: null,
                  iconName: 'calculator',
                  createdAt: '2026-12-01T10:00:00Z',
                  updatedAt: '2026-12-01T10:00:00Z',
                  usage: { tutors: 1, lessons: 1, materials: 0, bookings: 0 },
                },
              ],
              total: 1,
              limit: 20,
              offset: 0,
            });

          if (path === '/api/lessons/42') return json(lesson);

          if (path === '/api/lessons/42/assistant')
            return json({ configured: false, recording: null });

          if (path === '/api/lessons/42/messages') return json({ items: [], nextCursor: null });

          if (path === '/api/materials')
            return json([
              {
                id: 7,
                title: 'Конспект занятия',
                type: 'file',
                fileUrl: '/api/materials/7/download',
                fileName: 'lesson.pdf',
                fileSize: 42,
                tutor: lesson.tutor,
                subject: lesson.subject,
                lessons: [],
                description: null,
              },
            ]);

          if (path === '/api/materials/7/download')
            return route.fulfill({
              status: 200,
              contentType: 'application/pdf',
              body: Buffer.from('%PDF-1.4\n%%EOF'),
            });

          if (path === '/api/subjects') return json([{ id: 1, name: 'Математика' }]);

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('guest guard, sign in, group participants and role boundary', async ({ page }) => {
  const data = fixture();

  await data.install(page);

  const errors: string[] = [];

  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/lessons');
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('student@example.com');
  await page.getByLabel('Пароль', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Групповая математика' })).toBeVisible();
  await expect(page.getByText('Анна, Борис')).toBeVisible();
  await page.getByRole('link', { name: 'Подробнее' }).click();
  await expect(page.getByRole('heading', { name: 'Участники' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Борис' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Нет доступа' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual([
    'lumio_currency',
    'lumio_locale',
  ]);
});

test('mobile navigation fits screen, traps focus and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixture('student', true).install(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Здравствуйте, Тестовый ученик' })).toBeVisible();
  await page.getByRole('button', { name: 'Открыть навигацию' }).click();

  const dialog = page.getByRole('dialog');

  await expect(dialog).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});

test('catalog retry, detail route and unknown route', async ({ page }) => {
  const data = fixture();

  data.setTutorFailure(true);
  await data.install(page);
  await page.goto('/tutors');
  await expect(page.getByRole('heading', { name: 'Не получилось загрузить' })).toBeVisible();
  data.setTutorFailure(false);
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByRole('heading', { name: 'Тестовый преподаватель' })).toBeVisible();
  await page.getByRole('link', { name: 'О преподавателе' }).click();
  await expect(page.getByRole('heading', { name: 'О преподавателе' })).toBeVisible();
  await page.goto('/missing-page');
  await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible();
});

test('protected download and confirmed logout', async ({ page }) => {
  await fixture('student', true).install(page);
  await page.goto('/materials');
  await expect(page.getByRole('heading', { name: 'Конспект занятия' })).toBeVisible();

  const downloaded = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Скачать', exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe('lesson.pdf');
  await page.getByRole('button', { name: 'Выйти', exact: true }).click();

  const dialog = page.getByRole('dialog');

  await dialog.getByRole('button', { name: 'Выйти', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
});

test('admin route is available to admin', async ({ page }) => {
  await fixture('admin', true).install(page);
  await page.goto('/admin/subjects');
  await expect(page.getByRole('heading', { name: 'Предметы', exact: true })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Математика' })).toBeVisible();
});

test('guest language and currency update prices, persist and keep tutor content', async ({
  page,
}) => {
  await fixture().install(page);
  await page.goto('/tutors');
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Язык', exact: true }),
    'en'
  );
  await expect(page.getByRole('heading', { name: 'Tutors', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('Tutors — Lumio');
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Currency', exact: true }),
    'USD'
  );
  await expect(page.getByText(/USD\s+9\.00 \/ hour/)).toBeVisible();
  await expect(page.getByText('Demo exchange rates; amounts are approximate.')).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('banner').getByRole('combobox', { name: 'Language', exact: true })
  ).toHaveAttribute('data-value', 'en');
  await expect(
    page.getByRole('banner').getByRole('combobox', { name: 'Currency', exact: true })
  ).toHaveAttribute('data-value', 'USD');
  await page.getByRole('link', { name: 'About the tutor', exact: true }).click();
  await expect(page.getByText(/USD\s+9\.00 \/ hour/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Тестовый преподаватель', exact: true })
  ).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Language', exact: true }),
    'be'
  );
  await expect(page.getByRole('heading', { name: 'Пра выкладчыка', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'be');
});

test('account preferences override guest choices and survive refresh; failed save rolls back', async ({
  page,
}) => {
  const data = fixture('student', true, { locale: 'be', currency: 'EUR' });

  await data.install(page);
  await page.addInitScript(() => {
    localStorage.setItem('lumio_locale', 'en');
    localStorage.setItem('lumio_currency', 'USD');
  });
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Профіль', exact: true })).toBeVisible();
  await expect(
    page.getByRole('banner').getByRole('combobox', { name: 'Валюта', exact: true }).first()
  ).toHaveAttribute('data-value', 'EUR');

  const saved = page.waitForRequest(
    (req) => new URL(req.url()).pathname === '/api/profile' && req.method() === 'PATCH'
  );

  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Мова', exact: true }).first(),
    'en'
  );
  expect((await saved).postDataJSON()).toEqual({ locale: 'en' });
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
  data.setProfileFailure(true);
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Currency', exact: true }).first(),
    'RUB'
  );
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(
    page.getByRole('banner').getByRole('combobox', { name: 'Currency', exact: true }).first()
  ).toHaveAttribute('data-value', 'EUR');
});

test.describe('browser language', () => {
  test.use({ locale: 'en-US' });
  test('uses English for a new guest', async ({ page }) => {
    await fixture().install(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Find your tutor' })).toBeVisible();
    await page.goto('/tutors');
    await chooseOption(
      page.getByRole('banner').getByRole('combobox', { name: 'Language', exact: true }),
      'be'
    );
    await expect(page.getByText('4,5 · 2 водгукі')).toBeVisible();
    await chooseOption(
      page.getByRole('banner').getByRole('combobox', { name: 'Валюта', exact: true }),
      'USD'
    );
    await expect(page.getByText(/9,00\s+USD \/ гадзіна/)).toBeVisible();
  });
});

test('Belarusian dates in the cabinet and lesson schedule', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 24, 12));
  await fixture('student', true).install(page);
  await page.goto('/lessons');
  await expect(page.getByRole('heading', { name: 'Занятия', exact: true })).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Язык', exact: true }),
    'be'
  );
  await expect(page.getByRole('heading', { name: 'Заняткі', exact: true })).toBeVisible();

  await expect(page.locator('time')).toContainText('снежня');
  await expect(page.locator('header').first()).toContainText('аўторак, 24 лістапада');
  await page.getByRole('link', { name: 'Падрабязней' }).click();
  await expect(page.getByText(/1 снежня/)).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Мова', exact: true }),
    'en'
  );
  await expect(page.locator('header').first()).toContainText('Tuesday, November 24');
});
