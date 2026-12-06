import { test, expect, type Page } from '@playwright/test';
import { chooseOption } from './controls';

function fixture(role = 'admin') {
  const sessionUser = {
    id: 99,
    name: 'Администратор',
    email: 'admin@example.com',
    role,
    locale: 'ru',
    currency: 'BYN',
    mfaEnabled: true,
  };
  let users = Array.from({ length: 24 }, (_, index) => ({
    id: 100 + index,
    name: index === 0 ? 'Анна Репетитор' : `Ученик ${index}`,
    email: index === 0 ? 'anna@example.com' : `student${index}@example.com`,
    role: index === 0 ? 'tutor' : 'student',
    isActive: true,
    mfaEnabled: index === 0,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  }));

  users.push({ ...users[0], ...sessionUser, isActive: true });

  let subjects = [
    {
      id: 1,
      name: 'Математика',
      description: 'Алгебра и геометрия',
      iconName: 'calculator',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      usage: { tutors: 1, lessons: 1, materials: 0, bookings: 0 },
    },
  ];
  const lesson = {
    id: 42,
    topic: 'Групповая алгебра',
    scheduledAt: '2026-12-03T12:00:00Z',
    durationMinutes: 60,
    status: 'planned',
    students: [
      { id: 1, name: 'Анна' },
      { id: 2, name: 'Борис' },
    ],
    tutor: { id: 5, name: 'Репетитор' },
    subject: subjects[0],
  };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const requests: URL[] = [];
  let failWrite = false;
  let failStats = false;

  return {
    writes,
    requests,
    failNextWrite: () => {
      failWrite = true;
    },
    setStatsFailure: (value: boolean) => {
      failStats = value;
    },
    async install(page: Page) {
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const req = route.request();
          const url = new URL(req.url());
          const path = url.pathname;

          requests.push(url);

          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });

          if (path === '/api/auth/refresh')
            return json({
              user: sessionUser,
              accessToken: 'admin-test-token',
              expiresIn: 900,
            });

          if (path === '/api/profile') {
            if (req.method() === 'PATCH') {
              Object.assign(sessionUser, req.postDataJSON());

              return json(sessionUser);
            }

            return json({ user: sessionUser, student: null, tutor: null });
          }

          if (path === '/api/subjects') return json(subjects);

          if (path === '/api/auth/logout') return route.fulfill({ status: 204 });

          if (path.startsWith('/api/admin/') && role !== 'admin')
            return json({ error: 'Forbidden' }, 403);

          const paginate = <T>(items: T[]) => {
            const limit = Number(url.searchParams.get('limit') || 20);
            const offset = Number(url.searchParams.get('offset') || 0);

            return {
              items: items.slice(offset, offset + limit),
              limit,
              offset,
              total: items.length,
            };
          };

          if (req.method() !== 'GET') {
            const body = req.postDataJSON() || {};

            writes.push({ path, body });

            if (failWrite) {
              failWrite = false;

              return json({ error: 'Unavailable' }, 503);
            }

            const user = users.find((user) => path === `/api/admin/users/${user.id}`);

            if (user) {
              Object.assign(user, body, {
                updatedAt: new Date().toISOString(),
              });

              return json(user);
            }

            const id = Number(path.split('/').at(-1));

            if (path === '/api/admin/subjects' || path.startsWith('/api/admin/subjects/')) {
              if (req.method() === 'DELETE') {
                subjects = subjects.filter((subject) => subject.id !== id);

                return route.fulfill({ status: 204 });
              }

              if (subjects.some((subject) => subject.name === body.name && subject.id !== id))
                return json({ error: 'duplicate', code: 'SUBJECT_DUPLICATE' }, 409);

              if (req.method() === 'POST') {
                const subject = {
                  ...subjects[0],
                  ...body,
                  id: 20,
                  usage: { tutors: 0, lessons: 0, materials: 0, bookings: 0 },
                };

                subjects.push(subject);

                return json(subject, 201);
              }

              const subject = subjects.find((subject) => subject.id === id)!;

              Object.assign(subject, body);

              return json(subject);
            }

            if (path === '/api/admin/lessons/42/status') {
              lesson.status = body.status;

              return json({ id: 42, status: lesson.status });
            }
          }

          if (path === '/api/admin/users')
            return json(
              paginate(
                users.filter(
                  (user) =>
                    (!url.searchParams.get('search') ||
                      `${user.name} ${user.email}`.includes(url.searchParams.get('search')!)) &&
                    (!url.searchParams.get('role') || user.role === url.searchParams.get('role')) &&
                    (!url.searchParams.get('active') ||
                      String(user.isActive) === url.searchParams.get('active'))
                )
              )
            );

          if (path === '/api/admin/subjects')
            return json(
              paginate(
                subjects.filter(
                  (subject) =>
                    !url.searchParams.get('search') ||
                    subject.name.includes(url.searchParams.get('search')!)
                )
              )
            );

          if (path === '/api/admin/lessons')
            return json(
              paginate(
                !url.searchParams.get('status') || lesson.status === url.searchParams.get('status')
                  ? [lesson]
                  : []
              )
            );

          if (path === '/api/admin/stats') {
            if (failStats) return json({ error: 'Unavailable' }, 503);

            const days = Number(url.searchParams.get('days') || 30);

            return json({
              range: {
                days,
                timeZone: 'UTC',
                from: '2026-11-06T00:00:00Z',
                to: '2026-12-06T00:00:00Z',
              },
              totals: {
                users: 25,
                activeUsers: 24,
                blockedUsers: 1,
                subjects: subjects.length,
                lessons: 10,
                pendingBookings: 2,
                registrations: 3,
                completed: 5,
                activeParticipants: 8,
              },
              roles: { admin: 1, tutor: 1, student: 22, parent: 1 },
              lessonStatuses: { planned: 3, done: 5, cancelled: 2 },
              series: Array.from({ length: days }, (_, index) => ({
                date: new Date(Date.UTC(2026, 11, 5 - index)).toISOString().slice(0, 10),
                registrations: index % 3,
                lessons: index % 4,
                done: index % 2,
                cancelled: 0,
                participants: index % 4,
              })).reverse(),
            });
          }

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('admin users paginate, filter, preserve URL and confirm role/status changes; failed save keeps the draft', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'Пользователи', exact: true })).toBeVisible();
  await expect(page.getByText('1–20 из 25', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Следующая страница', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText('21–25 из 25', { exact: true })).toBeVisible();
  await chooseOption(page.getByRole('combobox', { name: 'Фильтр по роли' }), 'tutor');
  await expect(page).not.toHaveURL(/page=/);
  await page.getByLabel('Поиск по имени или email').fill('Анна');
  await expect(page).toHaveURL(/q=/);
  await page.reload();
  await expect(page.getByLabel('Поиск по имени или email')).toHaveValue('Анна');
  await expect(page.getByRole('combobox', { name: 'Фильтр по роли' })).toHaveAttribute(
    'data-value',
    'tutor'
  );
  await page
    .getByRole('button', {
      name: 'Редактировать пользователя: anna@example.com',
      exact: true,
    })
    .click();

  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Имя пользователя').fill('Анна Новая');
  await chooseOption(dialog.getByRole('combobox', { name: 'Статус аккаунта' }), 'false');
  data.failNextWrite();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog.getByText(/Пользователь выйдет из аккаунта/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('button', { name: 'Назад', exact: true }).click();
  await expect(dialog.getByLabel('Имя пользователя')).toHaveValue('Анна Новая');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Заблокирован', { exact: true })).toBeVisible();
  expect(data.writes.at(-1)?.body).toMatchObject({
    name: 'Анна Новая',
    role: 'tutor',
    isActive: false,
    expectedUpdatedAt: '2026-12-01T10:00:00Z',
  });
});

test('admin subjects validate duplicate names, edit and delete unused subjects; linked subjects are protected', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/admin/subjects');
  await expect(
    page.getByRole('button', {
      name: 'Удалить предмет: Математика',
      exact: true,
    })
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Добавить предмет', exact: true }).click();

  let dialog = page.getByRole('dialog');

  await dialog.getByLabel('Название предмета').fill('Математика');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Предмет с таким названием уже существует.');
  await dialog.getByLabel('Название предмета').fill('Астрономия');
  await dialog.getByLabel('Описание').fill('Небесные тела');
  await chooseOption(dialog.getByRole('combobox', { name: 'Значок' }), 'atom');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Астрономия', { exact: true })).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Редактировать предмет: Астрономия',
      exact: true,
    })
    .click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Название предмета').fill('Космос');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Удалить предмет: Космос', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Это действие нельзя отменить/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Космос', { exact: true })).toHaveCount(0);
});

test('admin lessons retain group members, filters and status confirmation', async ({ page }) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/admin/lessons');
  await expect(page.getByText('Анна, Борис', { exact: true })).toBeVisible();
  await page.getByLabel('Дата с', { exact: true }).fill('2026-12-01');
  await page.getByLabel('Дата по', { exact: true }).fill('2026-12-05');
  await chooseOption(
    page.getByRole('combobox', { name: 'Статус занятия', exact: true }),
    'planned'
  );
  await page.reload();
  await expect(page.getByLabel('Дата с', { exact: true })).toHaveValue('2026-12-01');
  await expect(page.getByRole('link', { name: 'Подробнее', exact: true })).toHaveAttribute(
    'href',
    '/lessons/42'
  );
  await page
    .getByRole('button', {
      name: 'Изменить статус занятия: Групповая алгебра',
      exact: true,
    })
    .click();

  const dialog = page.getByRole('dialog');

  await chooseOption(dialog.getByRole('combobox', { name: 'Новый статус' }), 'cancelled');
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(data.writes.at(-1)?.body).toEqual({
    status: 'cancelled',
    expectedStatus: 'planned',
  });
  await expect(
    page.getByRole('heading', { name: 'Занятия не найдены', exact: true })
  ).toBeVisible();
});

test('admin statistics show real response values, period controls, data table and retry', async ({
  page,
}) => {
  const data = fixture();

  data.setStatsFailure(true);
  await data.install(page);
  await page.goto('/admin');
  await expect(page.getByRole('alert')).toBeVisible();
  data.setStatsFailure(false);
  await page.getByRole('button', { name: 'Повторить', exact: true }).click();
  await expect(page.getByRole('img')).toHaveCount(3);
  await chooseOption(page.getByRole('combobox', { name: 'Период статистики' }), '7');
  await expect(page).toHaveURL(/days=7/);
  await page.getByText('Таблица данных по дням', { exact: true }).first().click();
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(8);
  expect(
    data.requests.some(
      (url) => url.pathname === '/api/admin/stats' && url.searchParams.get('days') === '7'
    )
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('admin-statistics.png'),
    fullPage: true,
  });
});

test('mobile administrator navigation and RU/EN/BY keep tables inside viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture().install(page);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Открыть навигацию', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Пользователи', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Пользователи', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await chooseOption(page.getByRole('combobox', { name: 'Язык' }), 'en');
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
  await chooseOption(page.getByRole('combobox', { name: 'Language' }), 'be');
  await expect(page.getByRole('heading', { name: 'Карыстальнікі', exact: true })).toBeVisible();
  await expect(page.getByLabel('Пошук па імені або email')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('admin-users-mobile.png'),
    fullPage: true,
  });
});

for (const role of ['student', 'parent', 'tutor'])
  test(`${role} cannot open nested admin pages`, async ({ page }) => {
    const data = fixture(role);

    await data.install(page);
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: 'Нет доступа', exact: true })).toBeVisible();
    expect(data.requests.some((url) => url.pathname.startsWith('/api/admin/'))).toBe(false);
  });
