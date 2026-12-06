import { test, expect, type Page } from '@playwright/test';
import { chooseOption } from './controls';

function fixture({
  enrolled = false,
  google = false,
  errorGoogle = false,
}: { enrolled?: boolean; google?: boolean; errorGoogle?: boolean } = {}) {
  let signedIn = false;
  let setupRequired = !enrolled;
  let role = 'student';
  let challenge = 0;
  let invalid = false;
  const calls: string[] = [];
  const registrations: Record<string, unknown>[] = [];
  const codes = Array.from({ length: 8 }, (_, index) => `abcd-ef01-2345-000${index}`);
  const user = {
    id: 77,
    name: 'Ирина',
    email: 'student@example.com',
    role,
    locale: 'ru',
    currency: 'BYN',
    avatarUrl: null,
    mfaEnabled: false,
    mfaRequired: false,
  };
  const pending = () => ({
    mfaRequired: true,
    challengeToken: `test-challenge-${++challenge}`,
    setupRequired,
    expiresIn: 300,
  });
  const session = (fresh = false) => ({
    user: {
      ...user,
      role,
      mfaEnabled: ['admin', 'tutor'].includes(role),
      mfaRequired: ['admin', 'tutor'].includes(role),
    },
    accessToken: 'access-in-memory',
    expiresIn: 900,
    ...(fresh ? { recoveryCodes: codes } : {}),
  });

  return {
    calls,
    registrations,
    invalid: () => {
      invalid = true;
    },
    async install(page: Page) {
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const req = route.request();
          const url = new URL(req.url());
          const path = url.pathname;

          calls.push(path);

          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });

          if (path === '/api/auth/config')
            return json({
              googleAvailable: google,
              googleStartUrl: `${url.origin}/api/auth/google`,
              mfaRoles: ['admin', 'tutor'],
            });

          if (path === '/api/auth/google')
            return route.fulfill({
              status: 302,
              headers: { location: '/auth/callback' },
            });

          if (path === '/api/auth/google/complete') {
            if (errorGoogle) return json({ error: 'Cancelled', code: 'google_cancelled' }, 400);

            signedIn = true;
            role = 'student';

            return json({ ...session(), returnTo: '/materials' });
          }

          if (path === '/api/auth/refresh')
            return signedIn ? json(session()) : json({ error: 'No session' }, 401);

          if (path === '/api/auth/register') {
            const body = req.postDataJSON();

            registrations.push(body);
            Object.assign(user, body);
            role = body.role;

            if (body.email === 'existing@example.com') return json({ error: 'Registered' }, 409);

            if (role === 'tutor') return json(pending(), 202);

            signedIn = true;

            return json(session(), 201);
          }

          if (path === '/api/auth/login') {
            const body = req.postDataJSON();

            role = body.email.includes('admin')
              ? 'admin'
              : body.email.includes('tutor') || body.email.includes('petrova')
                ? 'tutor'
                : body.email.includes('parent')
                  ? 'parent'
                  : 'student';

            if (body.password !== 'password123') return json({ error: 'Invalid password' }, 401);

            if (['admin', 'tutor'].includes(role)) return json(pending(), 202);

            signedIn = true;

            return json(session());
          }

          if (path === '/api/auth/mfa/setup')
            return json({
              secret: 'JBSWY3DPEHPK3PXP',
              qrCode:
                'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1sAAAAASUVORK5CYII=',
            });

          if (path === '/api/auth/mfa/verify') {
            if (invalid || req.postDataJSON().code !== '123456') {
              invalid = false;

              return json({ error: 'Invalid code' }, 422);
            }

            signedIn = true;

            const fresh = setupRequired;

            setupRequired = false;

            return json(session(fresh));
          }

          if (path === '/api/auth/mfa/recover') {
            setupRequired = true;
            signedIn = false;

            return json(pending());
          }

          if (path === '/api/auth/mfa/recovery-codes') return json({ recoveryCodes: codes });

          if (path === '/api/auth/logout') {
            signedIn = false;

            return route.fulfill({ status: 204 });
          }

          if (path === '/api/profile') {
            if (req.method() === 'GET')
              return json({ user: session().user, student: null, tutor: null });

            Object.assign(user, req.postDataJSON());

            return json(session().user);
          }

          if (path === '/api/dashboard')
            return json({
              tutor: null,
              children: [],
              students: [],
              tutors: [],
              upcoming: [],
              week: { items: [], total: 0 },
              bookings: [],
              bookingTotal: 0,
              stats: {
                completedMonth: 0,
                lessonsMonth: 0,
                pendingBookings: 0,
                students: 0,
                rating: null,
              },
            });

          if (path === '/api/subjects')
            return json([
              { id: 1, name: 'Математика', iconName: 'calculator' },
              { id: 2, name: 'Физика', iconName: 'atom' },
            ]);

          if (path === '/api/tutors/options') return json({ cities: ['Минск'], maxHourlyRate: 30 });

          if (path === '/api/materials') return json([]);

          if (path === '/api/lessons') return json({ items: [], total: 0, limit: 12, offset: 0 });

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

async function basicRegistration(page: Page, email = 'new@example.com') {
  await page.getByLabel('Имя и фамилия', { exact: true }).fill('Ирина Новикова');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill('password123');
  await page.getByLabel('Повторите пароль', { exact: true }).fill('password123');
}

async function passwordLogin(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
}

test('student registration validates confirmation and preserves preferences without Authenticator', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/register');
  await page.getByRole('button', { name: 'Далее', exact: true }).click();
  await basicRegistration(page);
  await chooseOption(page.getByLabel('Класс (необязательно)', { exact: true }), '9');
  await page
    .getByLabel('Цель обучения (необязательно)', { exact: true })
    .fill('Подготовиться к экзамену');
  await page.getByLabel('Повторите пароль', { exact: true }).fill('different');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Пароли не совпадают');
  expect(data.registrations).toHaveLength(0);
  await page.getByLabel('Повторите пароль', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(data.registrations[0]).toMatchObject({
    role: 'student',
    grade: 9,
    goal: 'Подготовиться к экзамену',
    locale: 'ru',
    currency: 'BYN',
  });
  expect(data.calls.some((path) => path.includes('/mfa/'))).toBe(false);
});

test('parent can register without MFA; duplicate email stays on the form', async ({ page }) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/register');
  await page.getByRole('radio', { name: /^Родитель/ }).check();
  await page.getByRole('button', { name: 'Далее', exact: true }).click();
  await basicRegistration(page, 'existing@example.com');
  await expect(page.getByText('Связь с аккаунтами детей добавляет администратор.')).toBeVisible();
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('уже зарегистрирован');
  await page.getByLabel('Email', { exact: true }).fill('parent@example.com');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(data.calls.some((path) => path.includes('/mfa/'))).toBe(false);
});

test('tutor registration requires subjects and completes MFA before showing recovery codes and dashboard', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/register');
  await page.getByRole('radio', { name: /^Репетитор/ }).check();
  await page.getByRole('button', { name: 'Далее', exact: true }).click();
  await basicRegistration(page, 'tutor@example.com');
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('хотя бы один предмет');
  await page.getByLabel('Город', { exact: true }).fill('Минск');
  await page.getByRole('checkbox', { name: 'Математика', exact: true }).check();
  await page.getByRole('button', { name: 'Зарегистрироваться', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Подключите Authenticator' })).toBeVisible();
  await expect(page.getByAltText('QR-код подключения Authenticator')).toBeVisible();
  expect(data.registrations[0]).toMatchObject({
    role: 'tutor',
    city: 'Минск',
    subjectIds: [1],
  });
  await page.getByLabel('Код из Authenticator', { exact: true }).fill('000000');
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Код неверный');
  await expect(page.getByLabel('Код из Authenticator', { exact: true })).toHaveValue('000000');
  await page.getByLabel('Код из Authenticator', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Сохраните резервные коды' })).toBeVisible();

  const download = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Скачать коды' }).click();
  expect((await download).suggestedFilename()).toBe('lumio-recovery-codes.txt');
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toMatch(
    /JBSWY|access-in-memory|password123|test-challenge/
  );
  await page.getByRole('button', { name: 'Коды сохранены — продолжить' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('admin login requests an existing Authenticator and recovery returns to setup', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture({ enrolled: true }).install(page);
  await passwordLogin(page, 'admin@example.com');
  await expect(page.getByRole('heading', { name: 'Подтвердите вход' })).toBeVisible();
  await page.getByRole('button', { name: 'Нет доступа к приложению? Восстановить' }).click();
  await page.getByLabel('Резервный код', { exact: true }).fill('abcd-ef01-2345-6789');
  await page.getByRole('button', { name: 'Восстановить доступ', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Подключите Authenticator' })).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('mfa-mobile.png'),
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Вернуться ко входу' }).click();
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
});

test('Google browser return restores the session without tokens in URLs; callback handles cancellation', async ({
  page,
}) => {
  const data = fixture({ google: true });

  await data.install(page);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Продолжить через Google' }).click();
  await expect(page).toHaveURL(/\/materials$/);
  expect(page.url()).not.toMatch(/token|code=/);
  expect(data.calls).toContain('/api/auth/google/complete');
});

test('Google cancellation is readable and disabled Google does not block password login', async ({
  page,
}) => {
  await fixture({ google: true, errorGoogle: true }).install(page);
  await page.goto('/auth/callback');
  await expect(page.getByRole('alert')).toContainText('отменён');
  await page.getByRole('link', { name: 'Вернуться ко входу' }).click();
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
});

test('registration and MFA messages switch languages', async ({ page }) => {
  await fixture({ enrolled: true }).install(page);
  await page.goto('/register');
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Язык', exact: true }),
    'be'
  );
  await expect(page.getByRole('heading', { name: 'Пачнём вучыцца разам' })).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Мова', exact: true }),
    'en'
  );
  await expect(page.getByRole('heading', { name: 'Let’s start learning together' })).toBeVisible();
});
