import { test, expect, type Page } from '@playwright/test';

function fixture(role = 'student', forbidden = false) {
  const user = {
    id: 90,
    name: 'Анна',
    email: 'anna@example.com',
    role,
    locale: 'ru',
    currency: 'BYN',
    avatarUrl: null,
  };
  const lesson = {
    id: 42,
    topic: 'Разбор задач',
    scheduledAt: '2026-11-25T12:00:00Z',
    durationMinutes: 60,
    status: 'done',
    tutor: { id: 11, name: 'Преподаватель' },
    students: [
      { id: 21, name: 'Анна' },
      { id: 22, name: 'Борис' },
    ],
    subject: { id: 1, name: 'Математика' },
    notes: 'Повторить формулы',
  };
  const messages = Array.from({ length: 4 }, (_, index) => ({
    _id: (index + 1).toString(16).padStart(24, '0'),
    lessonId: 42,
    senderId: index === 3 ? 90 : 91,
    senderRole: 'student',
    senderName: index === 3 ? 'Анна' : 'Борис',
    text: `Сообщение ${index + 1}`,
    createdAt: '2026-11-25T12:00:00Z',
    readBy: [{ userId: 91, readAt: '2026-11-25T12:00:00Z' }],
    clientMessageId: undefined as string | undefined,
  }));
  const sent: { text: string; clientMessageId: string }[] = [];
  const requests: URL[] = [];
  let fail = true;

  return {
    sent,
    requests,
    async install(page: Page) {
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

          if (path === '/api/auth/refresh')
            return json({ user, accessToken: 'lesson-token', expiresIn: 900 });

          if (path === '/api/lessons/42')
            return forbidden ? json({ error: 'Forbidden' }, 403) : json(lesson);

          if (
            ['board', 'homework', 'quizzes'].some(
              (section) => path === `/api/lessons/42/${section}`
            )
          )
            return json([]);

          if (path === '/api/lessons/42/assistant')
            return json({ configured: false, recording: null });

          if (path === '/api/lessons/42/messages') {
            if (request.method() === 'GET')
              return json(
                url.searchParams.get('before')
                  ? { items: messages.slice(0, 2), nextCursor: null }
                  : { items: messages.slice(2), nextCursor: messages[2]._id }
              );

            const body = request.postDataJSON();

            sent.push(body);

            let message = messages.find(
              (message) => message.clientMessageId === body.clientMessageId
            );

            if (!message) {
              message = {
                ...messages[0],
                _id: '000000000000000000000005',
                senderId: 90,
                senderName: 'Анна',
                text: body.text,
                clientMessageId: body.clientMessageId,
              };
              messages.push(message);
            }

            if (fail) {
              fail = false;

              return json({ error: 'Response lost' }, 503);
            }

            return json(message, 201);
          }

          if (path.endsWith('/read')) return json(messages.at(-1));

          if (path === '/api/materials')
            return json([
              {
                id: 7,
                title: 'Конспект',
                description: null,
                type: 'link',
                fileUrl: 'https://example.com/notes',
                fileName: null,
                fileSize: null,
                tutor: lesson.tutor,
                subject: lesson.subject,
                lessons: [{ id: 42, topic: lesson.topic }],
              },
            ]);

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('lesson chat loads earlier history and retries the same message without losing line breaks', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/lessons/42');
  await expect(page.getByText('Звонок недоступен', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти в звонок', exact: true })).toHaveCount(0);

  const messages = page.getByRole('list', {
    name: 'Сообщения занятия',
    exact: true,
  });

  await expect(messages.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Загрузить сообщения раньше', exact: true }).click();
  await expect(messages.getByRole('listitem')).toHaveCount(4);
  expect(
    data.requests.some((url) => url.searchParams.get('before') === '000000000000000000000003')
  ).toBe(true);

  const input = page.getByLabel('Сообщение', { exact: true });

  await input.fill('Первый вопрос');
  await input.press('Shift+Enter');
  await input.press('End');
  await page.keyboard.insertText('Второй вопрос');
  await input.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(input).toHaveValue('Первый вопрос\nВторой вопрос');
  await page.getByRole('button', { name: 'Отправить', exact: true }).click();
  await expect(input).toHaveValue('');
  expect(data.sent).toHaveLength(2);
  expect(data.sent[0]).toEqual(data.sent[1]);
  await expect(messages.getByRole('listitem')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Открыть ссылку', exact: true })).toHaveAttribute(
    'rel',
    'noopener noreferrer'
  );
});

for (const role of ['parent', 'admin'])
  test(`${role} can read lesson history and materials without media capture or message input`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fixture(role).install(page);
    await page.goto('/lessons/42');
    await expect(
      page.getByText('Вам доступен только просмотр чата.', { exact: true })
    ).toBeVisible();
    await expect(page.getByLabel('Сообщение', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Войти в звонок', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Конспект', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.screenshot({
      path: test.info().outputPath(`lesson-${role}-mobile.png`),
      fullPage: true,
    });
  });

test('a forbidden lesson does not expose chat, participants or call controls', async ({ page }) => {
  await fixture('student', true).install(page);
  await page.goto('/lessons/42');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Участники', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Чат занятия', exact: true })).toHaveCount(0);
});

test('assistant explains Groq network denial, shows partial progress and retries without deleting saved audio', async ({
  page,
}) => {
  await fixture('tutor').install(page);

  const record = {
    sessionId: 'a6ea3d5d-4c96-45bd-a2ea-f70221652ac0',
    status: 'failed',
    error: 'AI_NETWORK_ACCESS_DENIED',
    providerStatus: 403,
    stage: 'transcription',
    progress: { transcribed: 1, total: 3 },
    locale: 'ru',
    incomplete: false,
    audioExpired: false,
    expiresAt: '2026-12-30T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
    chunks: [0, 1, 2].map((index) => ({
      index,
      offset: 45 * index,
      duration: 45,
    })),
    segments: [
      {
        start: 0,
        end: 3,
        text: 'Разобрали дроби.',
        speaker: null,
        uncertain: false,
      },
    ],
    summary: null,
  };
  let retries = 0;

  await page.route('**/api/lessons/42/assistant**', (route) => {
    if (route.request().method() === 'POST') {
      expect(new URL(route.request().url()).searchParams.get('sessionId')).toBe(record.sessionId);
      retries++;
      record.status = 'processing';

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({ json: { configured: true, recording: record } });
  });
  await page.goto('/lessons/42');
  await expect(page.getByText(/Groq отклонил сетевой доступ \(403\)/)).toBeVisible();
  await expect(page.getByText('Расшифровано фрагментов: 1 из 3', { exact: true })).toBeVisible();
  await expect(page.getByText(/Показана расшифровка только обработанных фрагментов/)).toBeVisible();
  await page.getByText('Расшифровка с временными метками', { exact: true }).click();
  await expect(page.getByText('Разобрали дроби.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить обработку', exact: true }).click();
  await expect(page.getByText('Расшифровка и саммари…', { exact: true })).toBeVisible();
  expect(retries).toBe(1);
  await expect(page.getByText('Расшифровано фрагментов: 1 из 3', { exact: true })).toBeVisible();
});

test('unreliable transcript stays visible for review and tutor can retry with an explicit speech language', async ({
  page,
}) => {
  await fixture('tutor').install(page);

  const record = {
    sessionId: 'a6ea3d5d-4c96-45bd-a2ea-f70221652ac0',
    status: 'needs_review',
    error: 'AI_TRANSCRIPT_REVIEW_REQUIRED',
    qualityWarnings: ['unsupported_language'],
    speechLanguage: 'auto',
    progress: { transcribed: 1, total: 1 },
    locale: 'be',
    incomplete: false,
    audioExpired: false,
    expiresAt: '2027-01-01T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
    chunks: [{ index: 0, offset: 0, duration: 20 }],
    segments: [{ start: 0, end: 3, text: 'Są namy', speaker: null, uncertain: true }],
    summary: null,
  };
  let retry: unknown;

  await page.route('**/api/lessons/42/assistant**', (route) => {
    if (route.request().method() === 'POST') {
      retry = route.request().postDataJSON();
      record.status = 'processing';

      return route.fulfill({ status: 204 });
    }

    return route.fulfill({ json: { configured: true, recording: record } });
  });
  await page.goto('/lessons/42');
  await expect(page.getByText('Требуется проверка расшифровки', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: 'саммари не сформировано' })
  ).toBeVisible();
  await page.getByText('Расшифровка с временными метками', { exact: true }).click();
  await expect(page.getByText(/Są namy/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Язык речи', exact: true }).click();
  await page.getByRole('option', { name: 'Беларуская', exact: true }).click();
  await page.getByRole('button', { name: 'Повторить обработку', exact: true }).click();
  await expect(page.getByText('Расшифровка и саммари…', { exact: true })).toBeVisible();
  expect(retry).toEqual({ speechLanguage: 'be' });
});
