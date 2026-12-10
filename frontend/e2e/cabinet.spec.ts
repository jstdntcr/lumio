import { test, expect, type Page } from '@playwright/test';
import { chooseOption } from './controls';

function fixture(role: 'student' | 'tutor' | 'parent', empty = false) {
  const user = {
    id: 90,
    name: 'Тестовый пользователь',
    email: `${role}@example.com`,
    role,
    locale: 'ru',
    currency: 'BYN',
    avatarUrl: null,
    mfaEnabled: role === 'tutor',
    mfaRequired: role === 'tutor',
  };
  const subject = { id: 1, name: 'Математика', iconName: 'calculator' };
  const students = [
    { id: 21, name: 'Анна', grade: 9, phone: null, goal: 'Экзамен' },
    { id: 22, name: 'Борис', grade: 7, phone: null, goal: null },
  ];
  const tutor = {
    id: 11,
    userId: 90,
    name: user.name,
    bio: 'Практика',
    city: 'Минск',
    phone: '+375291234567',
    hourlyRate: 40,
    experienceYears: 5,
    rating: 4.7,
    reviewCount: 3,
    photoUrl: null,
    subjects: [subject],
  };
  let lessons = [
    {
      id: 101,
      topic: 'Групповая алгебра',
      scheduledAt: '2026-11-26T12:00:00Z',
      durationMinutes: 60,
      status: 'planned',
      tutor,
      students: [...students],
      subject,
      notes: null as string | null,
    },
    {
      id: 102,
      topic: 'Геометрия Бориса',
      scheduledAt: '2026-11-27T12:00:00Z',
      durationMinutes: 45,
      status: 'planned',
      tutor,
      students: [students[1]],
      subject,
      notes: null,
    },
    {
      id: 103,
      topic: 'Завершённая тема',
      scheduledAt: '2026-11-24T12:00:00Z',
      durationMinutes: 60,
      status: 'done',
      tutor,
      students: [students[0]],
      subject,
      notes: null,
    },
  ];
  const bookings = [
    {
      id: 31,
      tutorId: 11,
      studentId: 21,
      subjectId: 1,
      requestedAt: '2026-11-26T12:00:00Z',
      message: 'Хочу разобрать уравнения',
      status: 'pending',
      lessonId: null as number | null,
      tutor,
      student: students[0],
      subject,
    },
    {
      id: 32,
      tutorId: 11,
      studentId: 22,
      subjectId: 1,
      requestedAt: '2026-11-27T12:00:00Z',
      message: 'Повторить геометрию',
      status: 'pending',
      lessonId: null as number | null,
      tutor,
      student: students[1],
      subject,
    },
  ];
  let materials = [
    {
      id: 7,
      title: 'Конспект алгебры',
      description: 'Формулы',
      type: 'file',
      fileUrl: '/api/materials/7/download',
      fileName: 'lesson.pdf',
      fileSize: 512,
      tutor,
      subject,
      lessons: [{ id: 101, topic: 'Групповая алгебра' }],
    },
  ];
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const requests: URL[] = [];
  let failBooking = false;
  let failProfile = false;

  return {
    writes,
    requests,
    failBooking: () => {
      failBooking = true;
    },
    failProfile: () => {
      failProfile = true;
    },
    async install(page: Page) {
      await page.clock.setFixedTime(new Date('2026-11-26T09:00:00Z'));
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          const path = url.pathname;

          requests.push(url);

          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });
          let body: Record<string, unknown> = {};

          if (request.method() !== 'GET' && !path.endsWith('/upload')) {
            body = request.postDataJSON() || {};
            writes.push({ path, body });
          }

          if (path === '/api/auth/refresh')
            return json({ user, accessToken: 'cabinet-token', expiresIn: 900 });

          if (path === '/api/auth/logout') return route.fulfill({ status: 204 });

          if (path === '/api/subjects') return json([subject]);

          if (path === '/api/profile') {
            if (request.method() === 'GET')
              return json({
                user,
                student: role === 'student' ? students[0] : null,
                tutor: role === 'tutor' ? tutor : null,
              });

            if (failProfile) {
              failProfile = false;

              return json({ error: 'Unavailable' }, 503);
            }

            Object.assign(
              user,
              Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'profile'))
            );

            if (body.profile) Object.assign(role === 'tutor' ? tutor : students[0], body.profile);

            tutor.name = user.name;

            return json(user);
          }

          if (path === '/api/dashboard') {
            const child = Number(url.searchParams.get('studentId'));
            const allowed = empty
              ? []
              : lessons.filter(
                  (lesson) => !child || lesson.students.some((student) => student.id === child)
                );
            const week = allowed.filter(
              (lesson) =>
                lesson.scheduledAt >= url.searchParams.get('weekFrom')! &&
                lesson.scheduledAt < url.searchParams.get('weekTo')!
            );

            return json({
              tutor: role === 'tutor' ? tutor : null,
              children:
                role === 'parent' && !empty
                  ? students.map((student) => ({
                      ...student,
                      completedMonth: student.id === 21 ? 1 : 0,
                    }))
                  : [],
              students: empty ? [] : students,
              tutors: empty ? [] : [tutor],
              upcoming: allowed.filter((lesson) => lesson.status === 'planned').slice(0, 3),
              week: { items: week, total: week.length },
              bookings: empty
                ? []
                : bookings.filter((booking) => !child || booking.studentId === child),
              bookingTotal: bookings.length,
              stats: {
                completedMonth: allowed.filter((lesson) => lesson.status === 'done').length,
                lessonsMonth: allowed.length,
                pendingBookings: bookings.filter((booking) => booking.status === 'pending').length,
                students: 2,
                rating: 4.7,
              },
            });
          }

          if (path === '/api/bookings') return json(bookings);

          const bookingMatch = path.match(/^\/api\/bookings\/(\d+)\/status$/);

          if (bookingMatch) {
            if (failBooking) {
              failBooking = false;

              return json({ error: 'Unavailable' }, 503);
            }

            const booking = bookings.find((item) => item.id === Number(bookingMatch[1]))!;

            booking.status = String(body.status);
            booking.lessonId = Number(body.lessonId) || null;

            return json(booking);
          }

          if (path === '/api/lessons') {
            if (request.method() === 'POST') {
              const lesson = {
                ...lessons[0],
                ...body,
                id: 200,
                students: students.filter((student) =>
                  (body.studentIds as number[]).includes(student.id)
                ),
              };

              lessons.push(lesson as (typeof lessons)[number]);

              return json(lesson, 201);
            }

            const filtered = lessons
              .filter(
                (lesson) =>
                  (!url.searchParams.get('status') ||
                    lesson.status === url.searchParams.get('status')) &&
                  (!url.searchParams.get('studentId') ||
                    lesson.students.some(
                      (student) => student.id === Number(url.searchParams.get('studentId'))
                    )) &&
                  (!url.searchParams.get('from') ||
                    lesson.scheduledAt >= url.searchParams.get('from')!) &&
                  (!url.searchParams.get('to') || lesson.scheduledAt <= url.searchParams.get('to')!)
              )
              .sort(
                (a, b) =>
                  (url.searchParams.get('order') === 'DESC' ? -1 : 1) *
                  a.scheduledAt.localeCompare(b.scheduledAt)
              );
            const limit = Number(url.searchParams.get('limit') || 12);
            const offset = Number(url.searchParams.get('offset') || 0);

            return json({
              items: filtered.slice(offset, offset + limit),
              total: filtered.length,
              offset,
              limit,
            });
          }

          const lessonMatch = path.match(/^\/api\/lessons\/(\d+)(\/status)?$/);

          if (lessonMatch) {
            const lesson = lessons.find((item) => item.id === Number(lessonMatch[1]))!;

            if (request.method() === 'PATCH' || request.method() === 'PUT')
              Object.assign(lesson, body);

            return json(lesson);
          }

          if (path === '/api/materials') {
            if (request.method() === 'POST') {
              const material = {
                ...materials[0],
                ...body,
                id: 8,
                fileName: null,
                fileSize: null,
                lessons: lessons
                  .filter((lesson) => (body.lessonIds as number[]).includes(lesson.id))
                  .map((lesson) => ({ id: lesson.id, topic: lesson.topic })),
              };

              materials.push(material as unknown as (typeof materials)[number]);

              return json(material, 201);
            }

            return json(materials);
          }

          if (path === '/api/materials/upload') {
            writes.push({
              path,
              body: { multipart: request.postDataBuffer()?.toString() },
            });

            const material = { ...materials[0], id: 9, title: 'Новый файл' };

            materials.push(material);

            return json(material, 201);
          }

          const materialMatch = path.match(/^\/api\/materials\/(\d+)$/);

          if (materialMatch) {
            const id = Number(materialMatch[1]);
            const material = materials.find((item) => item.id === id)!;

            if (request.method() === 'DELETE') {
              materials = materials.filter((item) => item.id !== id);

              return route.fulfill({ status: 204 });
            }

            material.lessons = lessons
              .filter((lesson) => (body.lessonIds as number[]).includes(lesson.id))
              .map((lesson) => ({ id: lesson.id, topic: lesson.topic }));

            return json(material);
          }

          if (path.endsWith('/download'))
            return route.fulfill({
              status: 200,
              contentType: 'application/pdf',
              body: Buffer.from('%PDF-1.4\n%%EOF'),
            });

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('booking group selection requests the subject before pagination and loads groups after the first page', async ({
  page,
}) => {
  await fixture('tutor').install(page);

  const requests: URL[] = [];

  await page.route(
    (url) => url.pathname === '/api/lessons',
    async (route) => {
      const url = new URL(route.request().url());

      requests.push(url);

      const offset = Number(url.searchParams.get('offset') || 0);
      const limit = Number(url.searchParams.get('limit') || 100);
      const groups = Array.from({ length: 101 }, (_, index) => ({
        id: 500 + index,
        topic: `Выбор группы ${index + 1}`,
        scheduledAt: '2026-11-27T12:00:00Z',
        durationMinutes: 60,
        status: 'planned',
        subject: { id: 1, name: 'Математика' },
        students: [],
        tutor: { id: 11, name: 'Тестовый пользователь' },
      }));

      await route.fulfill({
        json: {
          total: groups.length,
          limit,
          offset,
          items: groups.slice(offset, offset + limit),
        },
      });
    }
  );
  await page.goto('/bookings');
  await page
    .locator('[data-booking-id="31"]')
    .getByRole('button', { name: 'Принять заявку', exact: true })
    .click();

  const dialog = page.getByRole('dialog');

  await chooseOption(
    dialog.getByRole('combobox', { name: 'Как провести занятие', exact: true }),
    'existing'
  );
  await expect(
    dialog.getByRole('button', { name: 'Показать ещё занятия', exact: true })
  ).toBeVisible();
  expect(requests[0].searchParams.get('subjectId')).toBe('1');
  await dialog.getByRole('button', { name: 'Показать ещё занятия', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'Показать ещё занятия', exact: true })
  ).toHaveCount(0);
  await chooseOption(dialog.getByLabel('Выберите занятие', { exact: true }), '600');
  await expect(dialog.getByLabel('Выберите занятие', { exact: true })).toHaveAttribute(
    'data-value',
    '600'
  );
  expect(requests.some((url) => url.searchParams.get('offset') === '100')).toBe(true);
});

test('student sees live lesson, tutors and booking outcomes; calendar filters survive reload', async ({
  page,
}) => {
  const data = fixture('student');

  await data.install(page);
  await page.goto('/dashboard');

  const next = page.getByRole('region', {
    name: 'Следующее занятие',
    exact: true,
  });

  await expect(next.getByText(/До начала:/)).toBeVisible();
  await expect(next.getByRole('link', { name: 'Перейти к занятию' })).toHaveAttribute(
    'href',
    '/lessons/101'
  );
  await expect(page.getByRole('heading', { name: 'Мои репетиторы' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Создать занятие' })).toHaveCount(0);
  await page.goto('/lessons');
  await chooseOption(page.getByRole('combobox', { name: 'Статус занятия' }), 'done');
  await expect(page.getByRole('heading', { name: 'Завершённая тема' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Групповая алгебра' })).toHaveCount(0);
  await chooseOption(page.getByRole('combobox', { name: 'Порядок по дате' }), 'DESC');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Статус занятия' })).toHaveAttribute(
    'data-value',
    'done'
  );
  await chooseOption(page.getByRole('combobox', { name: 'Вид расписания' }), 'calendar');
  await expect(page.getByRole('heading', { name: 'Завершённая тема' })).toBeVisible();
  await page.getByRole('button', { name: 'Следующая неделя', exact: true }).click();
  await expect(page).toHaveURL(/week=2026-11-30/);
  await expect(page.getByRole('heading', { name: 'Занятий пока нет' })).toBeVisible();
});

test('parent switches children, has read-only controls and gets a useful empty state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  const data = fixture('parent');

  await data.install(page);
  await page.goto('/dashboard');
  await chooseOption(page.getByRole('combobox', { name: 'Ребёнок' }), '22');
  await expect(page).toHaveURL(/studentId=22/);
  await expect(page.getByRole('heading', { name: 'Создать занятие' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Изменить занятие' })).toHaveCount(0);
  expect(
    data.requests.some(
      (url) => url.pathname === '/api/dashboard' && url.searchParams.get('studentId') === '22'
    )
  ).toBe(true);
  await expect(page.getByText('Платежи на платформе пока не учитываются.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('parent-mobile.png'),
    fullPage: true,
  });
  await page.unrouteAll();
  await fixture('parent', true).install(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Дети пока не добавлены' })).toBeVisible();
});

test('tutor retries accepting into a group, creates a group and confirms lesson status', async ({
  page,
}) => {
  const data = fixture('tutor');

  data.failBooking();
  await data.install(page);
  await page.goto('/dashboard');
  await page
    .locator('[data-booking-id="31"]')
    .getByRole('button', { name: 'Принять заявку' })
    .click();

  const dialog = page.getByRole('dialog');

  await chooseOption(dialog.getByRole('combobox', { name: 'Как провести занятие' }), 'existing');
  await chooseOption(dialog.getByLabel('Выберите занятие', { exact: true }), '101');
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Выберите занятие', { exact: true })).toHaveAttribute(
    'data-value',
    '101'
  );
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-booking-id="31"]')).toHaveCount(0);
  expect(
    data.writes.filter((write) => write.path === '/api/bookings/31/status').at(-1)?.body
  ).toEqual({ status: 'accepted', lessonId: 101 });
  await page.getByRole('button', { name: 'Создать занятие', exact: true }).click();
  const date = dialog.getByLabel('Дата занятия', { exact: true });
  const time = dialog.getByLabel('Время начала', { exact: true });
  const duration = dialog.getByLabel('Длительность, минут', { exact: true });
  const durationBefore = await duration.boundingBox();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(time).toHaveAttribute('aria-invalid', 'true');
  const dateBox = (await date.boundingBox())!;
  const timeBox = (await time.boundingBox())!;
  const durationBox = (await duration.boundingBox())!;
  expect(dateBox.width).toBeGreaterThanOrEqual(120);
  expect(timeBox.width).toBeGreaterThanOrEqual(120);
  expect(dateBox.y).toBe(timeBox.y);
  expect(durationBox.y).toBeGreaterThan(dateBox.y + dateBox.height);
  expect(durationBox.height).toBe(durationBefore?.height);
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDate = (await date.boundingBox())!;
  const mobileTime = (await time.boundingBox())!;
  expect(mobileTime.y).toBeGreaterThan(mobileDate.y + mobileDate.height);
  expect(mobileDate.x).toBe(mobileTime.x);
  await page.setViewportSize(desktopViewport);
  await dialog.getByLabel('Тема занятия', { exact: true }).fill('Новая группа');
  await date.fill('2026-11-27');
  await time.fill('15:00');
  await dialog.getByLabel('Анна', { exact: true }).check();
  await dialog.getByLabel('Борис', { exact: true }).check();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(data.writes.find((write) => write.path === '/api/lessons')?.body.studentIds).toEqual([
    21, 22,
  ]);

  const newCard = page.getByRole('heading', { name: 'Новая группа', exact: true }).locator('..');

  await newCard.getByRole('button', { name: 'Изменить занятие' }).click();
  await dialog.getByRole('button', { name: 'Завершить занятие', exact: true }).click();
  await dialog.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(data.writes.at(-1)).toEqual({
    path: '/api/lessons/200/status',
    body: { status: 'done' },
  });
  await page.setViewportSize({ width: 1536, height: 960 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('tutor-dashboard.png'),
    fullPage: true,
  });
});

test('profile keeps edits after an error, saves the role fields and supports Belarusian dates', async ({
  page,
}) => {
  const data = fixture('tutor');

  data.failProfile();
  await data.install(page);
  await page.goto('/profile');
  await page.getByLabel('Имя', { exact: true }).fill('Новое имя');
  await page.getByLabel('Стоимость часа, BYN', { exact: true }).fill('55');
  await page
    .getByLabel('О себе и подходе к обучению', { exact: true })
    .fill('Практические занятия');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Имя', { exact: true })).toHaveValue('Новое имя');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Изменения сохранены.')).toBeVisible();
  expect(
    data.writes.filter((write) => write.path === '/api/profile').at(-1)?.body.profile
  ).toMatchObject({
    hourlyRate: 55,
    bio: 'Практические занятия',
    subjectIds: [1],
  });
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Язык', exact: true }),
    'be'
  );
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Расклад на тыдзень' })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 3 }).filter({ hasText: 'лістапада' }).first()
  ).toBeVisible();
  await expect(page.locator('time').first()).toContainText('15:00');
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Мова', exact: true }),
    'en'
  );
  await expect(
    page
      .getByText('Average rating', { exact: true })
      .locator('..')
      .getByText('4.7', { exact: true })
  ).toBeVisible();
});

test('tutor uploads a file, updates attachments and confirms deletion', async ({ page }) => {
  const data = fixture('tutor');

  await data.install(page);
  await page.goto('/materials?create=1');

  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Название материала', { exact: true }).fill('Новый файл');
  await dialog.getByLabel('Файл', { exact: true }).setInputFiles({
    name: 'lesson.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await dialog.getByRole('checkbox', { name: /Групповая алгебра/ }).check();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    String(data.writes.find((write) => write.path.endsWith('/upload'))?.body.multipart)
  ).toContain('name="lessonIds"');
  await expect(page.getByRole('heading', { name: 'Новый файл', exact: true })).toBeVisible();

  const card = page.getByRole('heading', { name: 'Конспект алгебры', exact: true }).locator('..');

  await card.getByRole('button', { name: 'Прикрепить', exact: true }).click();
  await dialog.getByRole('checkbox', { name: /Геометрия Бориса/ }).check();
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(data.writes.find((write) => write.path === '/api/materials/7')?.body.lessonIds).toEqual([
    101, 102,
  ]);
  await card.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(dialog.getByText(/станет недоступен/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Конспект алгебры', exact: true })).toHaveCount(0);
});
