import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import { install, ready } from './fixtures/polish';
import { chooseOption } from './controls';
import type { Role } from '../src/api/types';

for (const role of ['student', 'tutor', 'parent', 'admin'] as Role[]) {
  test(`${role} stays out of the landing while the catalog remains accessible`, async ({
    page,
  }) => {
    await install(page, role);
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(role === 'admin' ? '/admin$' : '/dashboard$'));
    await page.goto('/tutors');
    await expect(page.getByRole('heading', { name: 'Анна Петрова' })).toBeVisible();
    await expect(page.getByRole('banner').locator('a[href="/"],a[href^="/#"]')).toHaveCount(0);
    await page.getByRole('banner').getByRole('link', { name: 'Lumio — главная' }).click();
    await expect(page).toHaveURL(new RegExp(role === 'admin' ? '/admin$' : '/dashboard$'));
  });
}

test('preferences use compact icons; invalid fields and password visibility are accessible', async ({
  page,
}) => {
  await install(page);
  await ready(page, '/login');
  const controls = page.getByRole('banner').getByRole('combobox');
  for (let index = 0; index < 3; index++) {
    await expect(controls.nth(index)).toHaveCSS('width', '44px');
    await expect(controls.nth(index).locator('svg')).toHaveCount(1);
    await expect(controls.nth(index)).toHaveAttribute('title', /.+/);
  }
  let submissions = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/login') submissions++;
  });
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Некоторые поля');
  const email = page.getByLabel('Email', { exact: true });
  const password = page.getByLabel('Пароль', { exact: true });
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await email.fill('incorrect');
  await password.fill('password123');
  await page.getByRole('button', { name: 'Показать пароль' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Скрыть пароль' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  expect(submissions).toBe(0);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations
  ).toEqual([]);
});

test('phone validation prevents invalid writes and avatar accepts photo files', async ({
  page,
}) => {
  await install(page, 'student');
  const writes: unknown[] = [];
  await page.route(
    (url) => url.pathname === '/api/profile',
    async (route) => {
      if (route.request().method() === 'PATCH') {
        writes.push(route.request().postDataJSON());
        return route.fulfill({
          json: {
            id: 99,
            name: 'Тестовый пользователь',
            role: 'student',
            locale: 'ru',
            currency: 'BYN',
            email: 'demo@example.com',
            avatarUrl: null,
          },
        });
      }
      await route.fallback();
    }
  );
  let photoUploaded = false;
  await page.route(
    (url) => url.pathname === '/api/profile/avatar',
    (route) => {
      photoUploaded =
        route.request().method() === 'POST' &&
        !!route.request().headers()['content-type']?.startsWith('multipart/form-data');
      return route.fulfill({
        json: {
          id: 99,
          name: 'Тестовый пользователь',
          role: 'student',
          locale: 'ru',
          currency: 'BYN',
          email: 'demo@example.com',
          avatarUrl: '/api/avatars/99-00000000-0000-4000-8000-000000000001.webp',
        },
      });
    }
  );
  const png = readFileSync(new URL('./fixtures/avatar.png', import.meta.url));
  await page.route(
    (url) => url.pathname === '/api/avatars/99-00000000-0000-4000-8000-000000000001.webp',
    (route) => route.fulfill({ contentType: 'image/png', body: png })
  );
  await ready(page, '/profile');
  const phone = page.getByLabel('Телефон', { exact: true });
  await phone.fill('wrong123');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toContainText('Некоторые поля');
  expect(writes).toHaveLength(0);
  await phone.fill('+375 (29) 123-45-67');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Изменения сохранены.')).toBeVisible();
  expect(writes).toHaveLength(1);
  await page
    .getByLabel('Загрузить фото', { exact: true })
    .setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png });
  await expect.poll(() => photoUploaded).toBe(true);
  await expect(page.getByRole('button', { name: 'Удалить фото', exact: true })).toBeVisible();
  await expect(
    page.locator('main img[src="/api/avatars/99-00000000-0000-4000-8000-000000000001.webp"]')
  ).toBeVisible();
  await expect(page.getByLabel('Ссылка на фото', { exact: true })).toHaveCount(0);
});

test('booking date and time are separate; extreme or distant dates cannot be submitted', async ({
  page,
}) => {
  await install(page, 'student');
  const writes: Record<string, unknown>[] = [];
  await page.route(
    (url) => url.pathname === '/api/bookings',
    async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const body = route.request().postDataJSON();
      writes.push(body);
      return route.fulfill({ json: { ...body, id: 1, status: 'pending' } });
    }
  );
  await ready(page, '/tutors/1');
  await page.getByRole('button', { name: 'Записаться', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const date = dialog.getByLabel('Дата занятия', { exact: true });
  const time = dialog.getByLabel('Время начала', { exact: true });
  const expectAligned = async () => {
    await expect
      .poll(async () => {
        const [dateBox, timeBox] = await Promise.all([date.boundingBox(), time.boundingBox()]);
        return dateBox && timeBox ? Math.abs(dateBox.y - timeBox.y) : Infinity;
      })
      .toBeLessThan(1);
  };

  await dialog.getByRole('button', { name: 'Открыть календарь' }).click();
  const calendar = page.getByRole('dialog', { name: 'Открыть календарь', exact: true });
  await expect(calendar).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(calendar).toHaveCount(0);
  await date.fill('222222-02-22');
  await time.fill('14:22');
  await dialog.getByLabel('Ваша цель или вопрос преподавателю').fill('Изучить тему');
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Некоторые поля');
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(time).not.toHaveAttribute('aria-invalid', 'true');
  await expectAligned();
  expect(writes).toHaveLength(0);
  await date.fill(new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10));
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  expect(writes).toHaveLength(0);
  const next = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await date.fill(next);
  await time.fill('25:61');
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(time).toHaveAttribute('aria-invalid', 'true');
  await expect(date).not.toHaveAttribute('aria-invalid', 'true');
  await expectAligned();
  expect(writes).toHaveLength(0);

  await time.fill('14:22');
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations
  ).toEqual([]);
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(dialog.getByRole('heading', { name: 'Заявка отправлена' })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0].requestedAt).toBe(new Date(next + 'T14:22').toISOString());
});

test('own messages can be edited with a preserved draft after a failed save', async ({ page }) => {
  await install(page, 'tutor');
  const original = {
    _id: '000000000000000000000001',
    lessonId: 42,
    senderId: 99,
    senderRole: 'tutor',
    senderName: 'Тестовый пользователь',
    text: 'Исходный текст',
    readBy: [],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  };
  let own = { ...original, editedAt: null as string | null };
  let fail = true;
  await page.route(
    (url) => url.pathname === '/api/lessons/42/messages',
    (route) =>
      route.fulfill({
        json: {
          items: [
            own,
            {
              ...original,
              _id: '000000000000000000000002',
              senderId: 101,
              senderName: 'Анна',
              text: 'Чужое сообщение',
            },
          ],
          nextCursor: null,
        },
      })
  );
  await page.route(
    (url) => url.pathname.endsWith('/messages/' + original._id),
    (route) => {
      if (fail) {
        fail = false;
        return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
      }
      expect(route.request().postDataJSON()).toEqual({
        text: 'Обновлённый текст',
        expectedText: 'Исходный текст',
      });
      own = {
        ...own,
        text: 'Обновлённый текст',
        editedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return route.fulfill({ json: own });
    }
  );
  await ready(page, '/lessons/42');
  await expect(page.getByRole('button', { name: /Изменить сообщение/ })).toHaveCount(1);
  await page.getByRole('button', { name: /Изменить сообщение/ }).click();
  const edit = page.getByLabel('Изменить сообщение', { exact: true });
  await edit.fill('Обновлённый текст');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(edit).toHaveValue('Обновлённый текст');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Обновлённый текст', { exact: true })).toBeVisible();
  await expect(page.getByText(/изменено/)).toBeVisible();
});

test('week reset returns to today and narrow price fields retain all digits', async ({ page }) => {
  await install(page, 'student');
  await ready(page, '/dashboard');
  const reset = page.getByRole('button', { name: 'Вернуться к текущей неделе' });
  const firstUrl = page.url();
  await page.getByRole('button', { name: 'Следующая неделя' }).click();
  await reset.click();
  await expect(page.getByText('Сегодня', { exact: true })).toBeVisible();
  await page.goto('/tutors');
  await page.setViewportSize({ width: 1280, height: 900 });
  const max = page.getByLabel('До', { exact: true });
  await max.fill('1500.00');
  const dimensions = await max.evaluate((element) => ({
    width: element.clientWidth,
    padding:
      parseFloat(getComputedStyle(element).paddingLeft) +
      parseFloat(getComputedStyle(element).paddingRight),
  }));
  expect(dimensions.width - dimensions.padding).toBeGreaterThan(90);
  await expect(max).toHaveValue('1500.00');
});

test('administrator exports statistics and inspects IDs without losing filters', async ({
  page,
}) => {
  await install(page, 'admin');
  await page.route(
    (url) => url.pathname === '/api/admin/stats/export',
    (route) => route.fulfill({ contentType: 'text/csv', body: 'date,lessons\n2026-12-01,1' })
  );
  await ready(page, '/admin');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Экспорт CSV', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await page.route(
    (url) => url.pathname === '/api/admin/entities',
    (route) => {
      const url = new URL(route.request().url());
      return route.fulfill({
        json: {
          items: [{ id: 12, name: 'Анна' }],
          total: 1,
          limit: 20,
          offset: 0,
          columns: ['id', 'name'],
          filters: ['id', 'userId'],
        },
      });
    }
  );
  await ready(page, '/admin/entities');
  await expect(page.getByText('Анна', { exact: true })).toBeVisible();
  const id = page.getByLabel('ID', { exact: true });
  await id.fill('abc');
  await page.locator('main').getByRole('button', { name: 'Найти', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Некоторые поля');
  await id.fill('12');
  await page.locator('main').getByRole('button', { name: 'Найти', exact: true }).click();
  await expect(page).toHaveURL(/id=12/);
  await page.reload();
  await expect(page.getByLabel('ID', { exact: true })).toHaveValue('12');
  await expect(page.getByRole('button', { name: 'Скопировать ID: 12', exact: true })).toBeVisible();
});

test('help, screenshots and policies are available in RU EN BY in public and cabinet navigation', async ({
  page,
}) => {
  await install(page);
  await ready(page, '/help');
  await expect(
    page.getByRole('heading', { name: 'Найти репетитора и подать заявку' })
  ).toBeVisible();
  const images = page.locator('main img');
  await expect(images).toHaveCount(4);
  for (const image of await images.all())
    expect(
      await image.evaluate(
        (element) =>
          (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0
      )
    ).toBe(true);
  await ready(page, '/terms');
  await expect(page.getByText(/Kozlovsky Maksim/)).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Язык', exact: true }),
    'en'
  );
  await expect(page.getByRole('heading', { name: 'Terms of use', exact: true })).toBeVisible();
  await ready(page, '/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy policy', exact: true })).toBeVisible();
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Language', exact: true }),
    'be'
  );
  await expect(
    page.getByRole('heading', { name: 'Канфідэнцыяльнасць', exact: true })
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
      .violations
  ).toEqual([]);
});
