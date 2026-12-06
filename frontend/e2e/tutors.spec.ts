import { chooseOption } from './controls';
import { test, expect, type Page } from '@playwright/test';

type Role = 'student' | 'tutor' | 'parent' | 'admin';

function fixture(role?: Role, eligible = true) {
  let signedIn = !!role;
  let activeRole = role || 'student';
  let failBooking = false;
  let hold: Promise<void> | undefined;
  let release: undefined | (() => void);
  let failReviewPage = false;
  const user = {
    id: 20,
    email: 'learner@example.com',
    name: 'Ирина',
    role: activeRole,
    locale: 'ru',
    currency: 'BYN',
    avatarUrl: null,
  };
  const subjects = [
    { id: 1, name: 'Математика', iconName: 'calculator' },
    { id: 2, name: 'Физика', iconName: 'atom' },
  ];
  const tutors = [
    {
      id: 1,
      name: 'Анна Петрова',
      bio: 'Помогаю понять математику.',
      city: 'Минск',
      hourlyRate: 30,
      rating: 4.5,
      reviewCount: 6,
      experienceYears: 10,
      photoUrl: null,
      subjects,
    },
    ...Array.from({ length: 13 }, (_, index) => ({
      id: index + 2,
      name: `Преподаватель ${index + 2}`,
      bio: 'Учимся вместе',
      city: 'Гродно',
      hourlyRate: 70,
      rating: 3,
      reviewCount: 0,
      experienceYears: 3,
      photoUrl: null,
      subjects: [subjects[1]],
    })),
  ];
  const reviews = Array.from({ length: 6 }, (_, index) => ({
    _id: String(index + 1).padStart(24, '0'),
    authorId: 50 + index,
    authorName: `Ученик ${index + 1}`,
    rating: index % 2 ? 4 : 5,
    comment: `Отзыв ${index + 1}`,
    createdAt: `2026-11-${String(index + 1).padStart(2, '0')}T12:00:00Z`,
    likes: [] as { userId: number }[],
    replies: [] as {
      _id: string;
      authorId: number;
      authorName: string;
      text: string;
      createdAt: string;
    }[],
  }));
  const requests: URL[] = [];
  const bookings: Record<string, unknown>[] = [];
  const sync = () => {
    tutors[0].reviewCount = reviews.length;
    tutors[0].rating = reviews.length
      ? reviews.reduce((total, item) => total + item.rating, 0) / reviews.length
      : 0;
  };

  return {
    requests,
    bookings,
    failBooking: () => {
      failBooking = true;
    },
    holdBooking: () => {
      hold = new Promise((resolve) => {
        release = resolve;
      });
    },
    releaseBooking: () => {
      release?.();
      hold = undefined;
    },
    failNextReviewPage: () => {
      failReviewPage = true;
    },
    async install(page: Page) {
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const req = route.request();
          const url = new URL(req.url());
          const path = url.pathname;
          const method = req.method();

          requests.push(url);

          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });
          const session = () => ({
            user: { ...user, role: activeRole },
            accessToken: 'test-access',
            expiresIn: 900,
          });

          if (path === '/api/auth/refresh')
            return signedIn ? json(session()) : json({ error: 'No session' }, 401);

          if (path === '/api/auth/login') {
            signedIn = true;
            activeRole = 'student';

            return json(session());
          }

          if (path === '/api/auth/logout') {
            signedIn = false;

            return route.fulfill({ status: 204 });
          }

          if (path === '/api/profile') {
            Object.assign(user, req.postDataJSON());

            return json(user);
          }

          if (path === '/api/subjects') return json(subjects);

          if (path === '/api/tutors/options')
            return json({ cities: ['Минск', 'Гродно'], maxHourlyRate: 70 });

          if (path === '/api/tutors') {
            const p = url.searchParams;
            let found = tutors.filter(
              (item) =>
                (!p.get('search') ||
                  item.name.includes(p.get('search')!) ||
                  item.subjects.some((subject) => subject.name.includes(p.get('search')!))) &&
                (!p.get('city') || item.city.includes(p.get('city')!)) &&
                (!p.get('minPrice') || item.hourlyRate >= Number(p.get('minPrice'))) &&
                (!p.get('maxPrice') || item.hourlyRate <= Number(p.get('maxPrice'))) &&
                (!p.get('minRating') || item.rating >= Number(p.get('minRating')))
            );
            const selected = (p.get('subjectIds') || p.get('subjectId'))?.split(',').map(Number);

            if (selected)
              found = found.filter((item) =>
                item.subjects.some((subject) => selected.includes(subject.id))
              );

            const sort = (p.get('sort') as 'rating' | 'hourlyRate' | 'experienceYears') || 'rating';
            const direction = p.get('order') === 'ASC' ? 1 : -1;

            found.sort((a, b) => (a[sort] - b[sort]) * direction);

            const offset = Number(p.get('offset') || 0);
            const limit = Number(p.get('limit') || 12);

            return json({
              items: found.slice(offset, offset + limit),
              total: found.length,
              offset,
              limit,
            });
          }

          if (path === '/api/tutors/1') return json(tutors[0]);

          if (path === '/api/tutors/1/interaction')
            return signedIn
              ? json({
                  studentId: activeRole === 'student' ? 7 : null,
                  canReview: activeRole === 'student' && eligible,
                  isOwnTutor: activeRole === 'tutor',
                })
              : json({ error: 'Unauthorized' }, 401);

          if (path === '/api/tutors/1/reviews/mine')
            return signedIn
              ? json(reviews.find((item) => item.authorId === user.id) || null)
              : json({ error: 'Unauthorized' }, 401);

          if (path === '/api/tutors/1/reviews' && method === 'GET') {
            const p = url.searchParams;

            if (p.has('before') && failReviewPage) {
              failReviewPage = false;

              return json({ error: 'Unavailable' }, 503);
            }

            let items = [...reviews].sort((a, b) => b._id.localeCompare(a._id));

            if (p.get('sort') === 'oldest') items.reverse();

            if (p.get('sort') === 'highest') items.sort((a, b) => b.rating - a.rating);

            if (p.get('sort') === 'lowest') items.sort((a, b) => a.rating - b.rating);

            const before = p.get('before');

            if (before) items = items.slice(items.findIndex((item) => item._id === before) + 1);

            const limit = Number(p.get('limit') || 5);
            const pageItems = items.slice(0, limit);

            return json({
              items: pageItems,
              nextCursor: items.length > limit ? pageItems.at(-1)!._id : null,
              rating: tutors[0].rating,
              reviewCount: reviews.length,
            });
          }

          if (!signedIn) return json({ error: 'Unauthorized' }, 401);

          if (path === '/api/bookings' && method === 'POST') {
            bookings.push(req.postDataJSON());

            if (hold) await hold;

            if (failBooking) {
              failBooking = false;

              return json({ error: 'Unavailable' }, 503);
            }

            return json(
              {
                id: 1,
                ...req.postDataJSON(),
                status: 'pending',
                lessonId: null,
              },
              201
            );
          }

          if (path === '/api/tutors/1/reviews' && method === 'POST') {
            if (!eligible || activeRole !== 'student') return json({ error: 'Forbidden' }, 403);

            const item = {
              ...reviews[0],
              _id: 'ffffffffffffffffffffffff',
              authorId: user.id,
              authorName: user.name,
              ...req.postDataJSON(),
              likes: [],
              replies: [],
            };

            reviews.push(item);
            sync();

            return json(item, 201);
          }

          const match = path.match(/^\/api\/reviews\/([^/]+)(?:\/(.*))?$/);

          if (match) {
            const item = reviews.find((row) => row._id === match[1]);

            if (!item) return json({ error: 'Not found' }, 404);

            const action = match[2];

            if (!action && method === 'PATCH') {
              Object.assign(item, req.postDataJSON());
              sync();

              return json(item);
            }

            if (!action && method === 'DELETE') {
              reviews.splice(reviews.indexOf(item), 1);
              sync();

              return route.fulfill({ status: 204 });
            }

            if (action === 'like') {
              item.likes = method === 'DELETE' ? [] : [{ userId: user.id }];

              return json(item);
            }

            if (action === 'replies') {
              item.replies.push({
                _id: 'reply1',
                authorId: user.id,
                authorName: user.name,
                text: req.postDataJSON().text,
                createdAt: new Date().toISOString(),
              });

              return json(item, 201);
            }

            if (action?.startsWith('replies/')) {
              item.replies = [];

              return route.fulfill({ status: 204 });
            }
          }

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('catalog applies combined filters and debounce without losing input focus or base currency', async ({
  page,
}) => {
  const data = fixture();

  await data.install(page);
  await page.goto('/tutors');
  await page.getByRole('heading', { name: 'Анна Петрова', exact: true }).waitFor();

  const aside = page.getByRole('complementary', { name: 'Фильтры' });

  await aside.getByRole('checkbox', { name: 'Математика', exact: true }).check();
  await aside.getByRole('checkbox', { name: 'Физика', exact: true }).check();
  await expect(page).toHaveURL(/subjectIds=1%2C2/);
  await aside.getByLabel('Город', { exact: true }).fill('Минск');
  await expect(page).toHaveURL(/city=/);
  await expect(aside.getByLabel('Город', { exact: true })).toBeFocused();
  await aside.getByLabel('От', { exact: true }).fill('20');
  await aside.getByLabel('До', { exact: true }).fill('40');
  await aside.getByRole('button', { name: 'Применить цену' }).click();
  await chooseOption(aside.getByLabel('Минимальный рейтинг', { exact: true }), '4');
  await chooseOption(page.getByLabel('Сортировка', { exact: true }), 'hourlyRate:ASC');

  const search = page.getByLabel('Предмет или имя', { exact: true });

  await search.fill('Анна');
  await expect(page).toHaveURL(/search=/);
  await expect(search).toBeFocused();
  expect(
    data.requests.some(
      (url) =>
        url.pathname === '/api/tutors' &&
        url.searchParams.get('subjectIds') === '1,2' &&
        url.searchParams.get('minPrice') === '20' &&
        url.searchParams.get('maxPrice') === '40' &&
        url.searchParams.get('search') === 'Анна'
    )
  ).toBe(true);
  await chooseOption(
    page.getByRole('banner').getByRole('combobox', { name: 'Валюта', exact: true }),
    'USD'
  );
  await expect(aside.getByLabel('До', { exact: true })).toHaveValue('12.00');
  expect(new URL(page.url()).searchParams.get('maxPrice')).toBe('40');
  await page.reload();
  await expect(page.getByLabel('Предмет или имя', { exact: true })).toHaveValue('Анна');
  await aside.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(page).toHaveURL(/\/tutors$/);
  await page.screenshot({
    path: test.info().outputPath('catalog-desktop.png'),
    fullPage: true,
  });
});

test('guest booking returns through login and student submits once with local time and server confirmation', async ({
  page,
}) => {
  const data = fixture();

  data.holdBooking();
  await data.install(page);
  await page.goto('/tutors/1');
  await page.getByRole('link', { name: 'Записаться', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('learner@example.com');
  await page.getByLabel('Пароль', { exact: true }).fill('password123');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();

  const dialog = page.getByRole('dialog');

  await expect(dialog.getByRole('heading', { name: 'Заявка на занятие' })).toBeVisible();
  await chooseOption(dialog.getByLabel('Предмет занятия'), '2');
  const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  await dialog.getByLabel('Дата занятия', { exact: true }).fill(day);
  await dialog.getByLabel('Время начала', { exact: true }).fill('12:30');
  await dialog.getByLabel('Ваша цель или вопрос преподавателю').fill('Разобрать задачи');
  await page.screenshot({ path: test.info().outputPath('booking-dialog.png') });
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click({ clickCount: 2 });
  await expect(dialog.getByRole('button', { name: 'Закрыть', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect.poll(() => data.bookings.length).toBe(1);
  expect(data.bookings[0]).toMatchObject({
    tutorId: 1,
    studentId: 7,
    subjectId: 2,
    message: 'Разобрать задачи',
    requestedAt: new Date(day + 'T12:30').toISOString(),
  });
  data.releaseBooking();
  await expect(dialog.getByRole('heading', { name: 'Заявка отправлена' })).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText('Ожидает подтверждения');
});

test('failed booking keeps draft and can be retried', async ({ page }) => {
  const data = fixture('student');

  data.failBooking();
  await data.install(page);
  await page.goto('/tutors/1');
  await page.getByRole('button', { name: 'Записаться', exact: true }).click();

  const dialog = page.getByRole('dialog');

  const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  await dialog.getByLabel('Дата занятия', { exact: true }).fill(day);
  await dialog.getByLabel('Время начала', { exact: true }).fill('12:30');
  await dialog.getByLabel('Ваша цель или вопрос преподавателю').fill('Подготовка к экзамену');
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Ваша цель или вопрос преподавателю')).toHaveValue(
    'Подготовка к экзамену'
  );
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(dialog.getByRole('heading', { name: 'Заявка отправлена' })).toBeVisible();
});

test('reviews support cursor pages, sorting, create, edit, like and confirmed delete', async ({
  page,
}) => {
  await fixture('student').install(page);
  await page.goto('/tutors/1?tab=reviews');
  await expect(page.getByRole('article')).toHaveCount(5);
  await page.getByRole('button', { name: 'Ещё отзывы' }).click();
  await expect(page.getByRole('article')).toHaveCount(6);
  await chooseOption(page.getByLabel('Порядок отзывов', { exact: true }), 'highest');
  await expect(page.getByRole('article').first()).toContainText('Отзыв 5');
  await page.getByLabel('Ваш отзыв', { exact: true }).fill('Понятные объяснения');
  await chooseOption(page.getByLabel('Ваша оценка', { exact: true }), '4');
  await page.getByRole('button', { name: 'Опубликовать отзыв' }).click();
  await expect(page.getByRole('heading', { name: 'Ваш отзыв опубликован' })).toBeVisible();
  await page.getByRole('button', { name: 'Редактировать отзыв' }).click();
  await page.getByLabel('Ваш отзыв', { exact: true }).fill('Теперь всё понятно');
  await page.getByRole('button', { name: 'Сохранить отзыв' }).click();
  await expect(page.getByRole('button', { name: 'Редактировать отзыв' })).toBeVisible();

  const helpful = page.getByRole('article').first().getByRole('button', { name: 'Полезный отзыв' });

  await helpful.click();
  await expect(helpful).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Удалить отзыв', exact: true }).click();

  const dialog = page.getByRole('dialog');

  await dialog.getByRole('button', { name: 'Удалить отзыв', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Опубликовать отзыв' })).toBeVisible();
});

test('teacher can reply and remove own reply', async ({ page }) => {
  await fixture('tutor').install(page);
  await page.goto('/tutors/1?tab=reviews');
  await expect(page.getByRole('button', { name: 'Записаться', exact: true })).toBeDisabled();

  const card = page.getByRole('article').first();

  await card.getByRole('button', { name: 'Ответить на отзыв' }).click();
  await card.getByLabel('Ответ преподавателя').fill('Спасибо за отзыв!');
  await card.getByRole('button', { name: 'Отправить ответ' }).click();
  await expect(card.getByText('Спасибо за отзыв!')).toBeVisible();
  await card.getByRole('button', { name: 'Удалить ответ' }).click();
  await expect(card.getByText('Спасибо за отзыв!')).toHaveCount(0);
});

for (const role of ['parent', 'student'] as const)
  test(`${role} permissions and mobile filter drawer`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await fixture(role, false).install(page);
    await page.goto('/tutors/1?tab=reviews');
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Опубликовать отзыв' })).toHaveCount(0);
    await page.screenshot({
      path: test.info().outputPath('profile-mobile.png'),
      fullPage: true,
    });

    if (role === 'parent')
      await expect(page.getByRole('button', { name: 'Записаться', exact: true })).toBeDisabled();

    await page.goto('/tutors');
    await page.getByRole('button', { name: 'Фильтры', exact: true }).click();

    const dialog = page.getByRole('dialog');

    await dialog.getByRole('checkbox', { name: 'Математика', exact: true }).check();
    await page.screenshot({
      path: test.info().outputPath('filters-mobile.png'),
    });
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    if (role === 'student') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Показать результаты' }).click();

    await expect(dialog).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath('catalog-mobile.png'),
      fullPage: true,
    });
  });

test('styled filters support keyboard, optional values, city suggestions and slider keys', async ({
  page,
}) => {
  await fixture().install(page);
  await page.route(
    (url) => url.pathname === '/api/subjects',
    (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          [
            'Математика',
            'Физика',
            'Английский',
            'Биология',
            'История',
            'Программирование',
            'Химия',
            'Русский язык',
          ].map((name, index) => ({ id: index + 1, name, iconName: null }))
        ),
      })
  );
  await page.goto('/tutors');
  await expect(page.getByRole('heading', { name: 'Анна Петрова', exact: true })).toBeVisible();

  const aside = page.getByRole('complementary', { name: 'Фильтры' });
  const checkbox = aside.getByRole('checkbox', {
    name: 'Математика',
    exact: true,
  });

  await checkbox.focus();
  await checkbox.press('Space');
  await expect(checkbox).toBeChecked();
  await checkbox.press('Space');
  await expect(checkbox).not.toBeChecked();
  await page.screenshot({
    path: test.info().outputPath('styled-subject-scrollbar.png'),
  });

  const city = aside.getByLabel('Город', { exact: true });

  await city.fill('Ми');
  await expect(page.getByRole('listbox', { name: 'Город', exact: true })).toBeVisible();
  await city.press('ArrowDown');
  await city.press('Enter');
  await expect(city).toHaveValue('Минск');
  await expect(city).toBeFocused();
  await city.fill('Свой город');
  await expect(page.getByText('Можно оставить свой город.')).toBeVisible();
  await city.press('Escape');
  await expect(city).toHaveValue('Свой город');
  await city.fill('');
  await city.press('Escape');

  const rating = aside.getByRole('combobox', {
    name: 'Минимальный рейтинг',
    exact: true,
  });

  await chooseOption(rating, '4.5');
  await expect(rating).toHaveAttribute('data-value', '4.5');
  await chooseOption(rating, '');
  expect(new URL(page.url()).searchParams.has('minRating')).toBe(false);

  const slider = aside.getByRole('slider', { name: 'Максимальная цена' });

  await slider.focus();
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('1');
  await slider.press('End');
  await expect(slider).toHaveValue('70');
  await rating.focus();
  await rating.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Любой рейтинг', exact: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('option', { name: '4,5+', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rating).toHaveAttribute('data-value', '4.5');
  await expect(rating).toBeFocused();
  await rating.click();
  await page.screenshot({
    path: test.info().outputPath('styled-filters-desktop.png'),
  });
  await page.keyboard.press('Escape');
});

test('styled dropdowns inside mobile dialogs keep focus and Escape closes one layer at a time', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture('student').install(page);
  await page.goto('/tutors');
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click();

  const drawer = page.getByRole('dialog');
  const rating = drawer.getByRole('combobox', {
    name: 'Минимальный рейтинг',
    exact: true,
  });

  await rating.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeVisible();
  await expect(rating).toBeFocused();

  const city = drawer.getByLabel('Город', { exact: true });

  await city.fill('Ми');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await page.goto('/tutors/1');
  await page.getByRole('button', { name: 'Записаться', exact: true }).click();

  const dialog = page.getByRole('dialog');
  const subject = dialog.getByRole('combobox', { name: 'Предмет занятия' });

  await chooseOption(subject, '2');
  await expect(subject).toHaveAttribute('data-value', '2');
  await expect(subject).toBeFocused();
  await subject.click();
  await page.screenshot({
    path: test.info().outputPath('styled-booking-select-mobile.png'),
  });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
