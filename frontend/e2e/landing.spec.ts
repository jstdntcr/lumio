import { chooseOption } from './controls';
import { test, expect, type Page } from '@playwright/test';
const subjects = [
  { id: 1, name: 'Математика', iconName: 'calculator' },
  { id: 2, name: 'Физика', iconName: 'atom' },
];
const tutors = Array.from({ length: 14 }, (_, index) => ({
  id: index + 1,
  name: `Преподаватель ${index + 1}`,
  bio: 'Индивидуальный подход к сложным темам.',
  city: index === 13 ? 'Гродно' : 'Минск',
  hourlyRate: 30,
  rating: index === 0 ? 5 : 0,
  reviewCount: index === 0 ? 2 : 0,
  experienceYears: 5,
  photoUrl: null,
  subjects: [subjects[index === 13 ? 1 : 0]],
}));

function landingFixture() {
  let failTutors = false;
  let failSubjects = false;
  let failReviews = false;
  let empty = false;
  const requests: URL[] = [];

  return {
    requests,
    fail: (resource: 'tutors' | 'subjects' | 'reviews', value: boolean) => {
      if (resource === 'tutors') failTutors = value;
      else if (resource === 'subjects') failSubjects = value;
      else failReviews = value;
    },
    empty: () => {
      empty = true;
    },
    async install(page: Page) {
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const url = new URL(route.request().url());

          requests.push(url);

          const json = (data: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(data),
            });

          if (url.pathname === '/api/auth/refresh') return json({ error: 'No session' }, 401);

          if (url.pathname === '/api/subjects')
            return failSubjects ? json({ error: 'Unavailable' }, 503) : json(empty ? [] : subjects);

          if (url.pathname === '/api/tutors/options')
            return json({ cities: ['Минск', 'Гродно'], maxHourlyRate: 30 });

          if (url.pathname === '/api/tutors') {
            if (failTutors) return json({ error: 'Unavailable' }, 503);

            const search = url.searchParams.get('search')?.toLowerCase();
            const city = url.searchParams.get('city')?.toLowerCase();
            const subjectId = Number(url.searchParams.get('subjectId'));
            const found = (empty ? [] : tutors).filter(
              (tutor) =>
                (!search ||
                  tutor.name.toLowerCase().includes(search) ||
                  tutor.subjects.some((subject) => subject.name.toLowerCase().includes(search))) &&
                (!city || tutor.city.toLowerCase().includes(city)) &&
                (!subjectId || tutor.subjects.some((subject) => subject.id === subjectId))
            );
            const limit = Number(url.searchParams.get('limit') || 12);
            const offset = Number(url.searchParams.get('offset') || 0);

            return json({
              items: found.slice(offset, offset + limit),
              total: found.length,
              limit,
              offset,
            });
          }

          if (url.pathname === '/api/tutors/1/reviews')
            return failReviews
              ? json({ error: 'Unavailable' }, 503)
              : json({
                  items: [
                    {
                      _id: 'r1',
                      authorName: 'Алина',
                      rating: 5,
                      comment: 'Теперь задачи стали понятнее.',
                      createdAt: '2026-11-24T12:00:00Z',
                    },
                    {
                      _id: 'r2',
                      authorName: 'Денис',
                      rating: 4,
                      comment: 'Разобрали сложную тему вместе.',
                      createdAt: '2026-11-23T12:00:00Z',
                    },
                  ],
                  nextCursor: null,
                });

          if (/^\/api\/tutors\/\d+$/.test(url.pathname))
            return json(tutors[Number(url.pathname.split('/').pop()) - 1]);

          return json({ error: 'Not found' }, 404);
        }
      );
    },
  };
}

test('landing shows API subjects, four tutors, real totals, prices and reviews', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });

  const data = landingFixture();

  await data.install(page);

  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Найдите своего репетитора' })).toBeVisible();
  await expect(page).toHaveTitle('Найдите своего репетитора — Lumio');
  await expect(page.getByText('14 репетиторов в каталоге')).toBeVisible();

  const featured = page.getByRole('region', {
    name: 'Познакомьтесь с преподавателями',
  });

  await expect(featured.getByRole('heading', { level: 3 })).toHaveCount(4);
  await expect(featured.getByText(/30,00\s+BYN \/ час/)).toHaveCount(4);
  await expect(page.getByText('Теперь задачи стали понятнее.')).toBeVisible();
  await expect(page.getByText('Алина', { exact: true })).toBeVisible();
  expect(
    data.requests.some(
      (url) => url.pathname === '/api/tutors' && url.searchParams.get('limit') === '4'
    )
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('landing-desktop.png'),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test('hero search reaches API, survives reload and can be cleared', async ({ page }) => {
  const data = landingFixture();

  await data.install(page);
  await page.goto('/');
  await page.getByLabel('Предмет или имя', { exact: true }).fill(' Математика ');
  await page.getByLabel('Город', { exact: true }).fill(' Минск ');
  await page.getByRole('button', { name: 'Найти', exact: true }).click();
  await expect(page).toHaveURL(/\/tutors\?search=.*&city=/);
  await expect(
    page.getByRole('heading', { name: 'Репетиторы', level: 1, exact: true })
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Преподаватель 1', exact: true })).toBeVisible();
  expect(
    data.requests.some(
      (url) =>
        url.pathname === '/api/tutors' &&
        url.searchParams.get('search') === 'Математика' &&
        url.searchParams.get('city') === 'Минск'
    )
  ).toBe(true);
  await page.getByRole('button', { name: 'Далее', exact: true }).click();
  await expect(page).toHaveURL(/offset=12/);
  await expect(page.getByRole('heading', { name: 'Преподаватель 13', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Преподаватель 13', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить поиск' }).click();
  await expect(page).toHaveURL(/\/tutors$/);
});

test('subject link filters the catalog; anchors work from another page', async ({ page }) => {
  const data = landingFixture();

  await data.install(page);
  await page.goto('/');
  await page
    .getByRole('list', { name: 'Выберите свой предмет' })
    .getByRole('link', { name: 'Физика', exact: true })
    .click();
  await expect(page).toHaveURL(/subjectId=2/);
  await expect(page.getByRole('heading', { name: 'Преподаватель 14', exact: true })).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'Цены', exact: true }).click();
  await expect(page).toHaveURL(/\/#pricing$/);

  const pricing = page.getByRole('region', { name: 'Ваш формат. Ваш бюджет.' });

  await expect(pricing).toBeInViewport();
  await expect(pricing).toBeFocused();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('banner').getByRole('link', { name: 'Цены', exact: true }).click();
  await expect(pricing).toBeInViewport();
  // Also verify a direct anchor before the lazy home chunk has been rendered.
  await page.goto('/#how-it-works');

  const how = page.getByRole('region', { name: 'Как это работает' });

  await expect(how).toBeInViewport();
  await expect(how).toBeFocused();
});

test('empty results and independent API errors keep the landing usable', async ({ page }) => {
  const data = landingFixture();

  data.fail('tutors', true);
  data.fail('reviews', true);
  await data.install(page);
  await page.goto('/');

  const featured = page.getByRole('region', {
    name: 'Познакомьтесь с преподавателями',
  });

  await expect(featured.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Выберите свой предмет' })).toBeVisible();
  data.fail('tutors', false);
  await featured.getByRole('button', { name: 'Повторить' }).click();
  await expect(featured.getByRole('heading', { name: 'Преподаватель 1' })).toBeVisible();

  const reviews = page.getByRole('region', {
    name: 'О занятиях — от первого лица',
  });

  await expect(reviews.getByRole('alert')).toBeVisible();
  data.fail('reviews', false);
  await reviews.getByRole('button', { name: 'Повторить' }).click();
  await expect(reviews.getByText('Теперь задачи стали понятнее.')).toBeVisible();
  await page.goto('/tutors?search=not-a-match');
  await expect(
    page.getByRole('heading', { name: 'По вашему запросу никого не нашли' })
  ).toBeVisible();
  data.empty();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Репетиторов пока нет' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Здесь будут истории учеников' })).toBeVisible();
});

test('mobile landing has no overflow and RU/EN/BY and currency controls stay synchronized', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await landingFixture().install(page);
  await page.goto('/');

  const header = page.getByRole('banner');
  const footer = page.getByRole('contentinfo');

  await chooseOption(header.getByRole('combobox', { name: 'Язык', exact: true }), 'en');
  await expect(page.getByRole('heading', { name: 'Find your tutor', exact: true })).toBeVisible();
  await expect(footer.getByRole('combobox', { name: 'Language', exact: true })).toHaveAttribute(
    'data-value',
    'en'
  );
  await chooseOption(footer.getByRole('combobox', { name: 'Currency', exact: true }), 'EUR');
  await expect(header.getByRole('combobox', { name: 'Currency', exact: true })).toHaveAttribute(
    'data-value',
    'EUR'
  );
  await expect(
    page.getByRole('region', { name: 'Meet your tutors' }).getByText(/EUR\s+8\.40 \/ hour/)
  ).toHaveCount(4);
  await chooseOption(header.getByRole('combobox', { name: 'Language', exact: true }), 'be');
  await expect(page.getByRole('heading', { name: 'Знайдзіце свайго рэпетытара' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Як гэта працуе', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({
    path: test.info().outputPath('landing-mobile.png'),
    fullPage: true,
  });
  await header.getByRole('link', { name: 'Увайсці', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'З вяртаннем' })).toBeVisible();
});

const railSubjects = [
  'Программирование',
  'Математика',
  'Английский язык',
  'Белорусский язык',
  'Физика',
  'Химия',
  'Биология',
  'История',
  'География',
].map((name, index) => ({ id: index + 1, name, iconName: 'book' }));

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test(`page transitions keep navigation, anchors and shared header working (${reducedMotion})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion });
    await landingFixture().install(page);
    await page.goto('/');

    const header = await page.getByRole('banner').elementHandle();

    await page.getByRole('banner').getByRole('link', { name: 'Начать', exact: true }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(
      page.getByRole('heading', { name: 'Начнём учиться вместе', exact: true })
    ).toBeVisible();
    await expect(page.locator('.route-page')).toHaveCount(1);
    await expect(page.locator('.route-page')).toHaveCSS('opacity', '1');
    await expect(page.locator('.route-page')).toHaveCSS('transform', 'none');
    expect(await header!.evaluate((node) => node === document.querySelector('header'))).toBe(true);

    const registration = await page.locator('.route-page').elementHandle();

    await page.getByRole('link', { name: 'Уже есть аккаунт? Войти', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'С возвращением', exact: true })).toBeVisible();
    expect(await registration!.evaluate((node) => node.isConnected)).toBe(false);
    await page.goBack();
    await expect(
      page.getByRole('heading', { name: 'Начнём учиться вместе', exact: true })
    ).toBeVisible();
    await page.getByRole('banner').getByRole('link', { name: 'Цены', exact: true }).click();

    const pricing = page.getByRole('region', {
      name: 'Ваш формат. Ваш бюджет.',
    });

    await expect(pricing).toBeInViewport();
    await expect(pricing).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  });

async function installRail(page: Page) {
  await landingFixture().install(page);
  await page.route('**/api/subjects', (route) => route.fulfill({ json: railSubjects }));
  await page.goto('/');

  const rail = page.getByRole('list', { name: 'Выберите свой предмет' });

  await rail.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);

  return rail;
}

test('subject marquee moves right across the viewport, pauses and supports manual navigation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const rail = await installRail(page);
  const track = page.locator('.rail-track');
  const position = () =>
    track.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).m41);
  const initial = await position();

  await expect.poll(position).toBeGreaterThan(initial + 8);

  const bounds = await page.locator('.rail-viewport').boundingBox();

  expect(Math.abs(bounds!.x)).toBeLessThan(1);
  expect(bounds!.width).toBe(1280);
  await page.locator('.rail-viewport').hover();

  const hovered = await position();

  await page.waitForTimeout(350);
  expect(Math.abs((await position()) - hovered)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Листать вперёд', exact: true }).click();
  expect(Math.abs((await position()) - hovered)).toBeGreaterThan(100);
  await page.keyboard.press('Tab');
  await rail.getByRole('link').first().focus();
  await page.mouse.move(0, 0);
  await expect(rail.getByRole('link').first()).toBeInViewport();

  const focused = await position();

  await page.waitForTimeout(350);
  expect(Math.abs((await position()) - focused)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Остановить автопрокрутку' }).click();
  await page.getByRole('heading', { name: 'Выберите свой предмет' }).click();
  await page.mouse.move(0, 0);
  await expect
    .poll(() => track.evaluate((node) => node.getAnimations()[0]?.playState))
    .toBe('paused');

  const paused = await position();

  await page.waitForTimeout(350);
  expect(Math.abs((await position()) - paused)).toBeLessThanOrEqual(1);
  await expect(page.getByRole('button', { name: 'Продолжить автопрокрутку' })).toBeVisible();
  // The loop stays linear across its boundary; duplicate cards retain usable links.
  await track.evaluate((node) => {
    const animation = node.getAnimations()[0];

    animation.currentTime = Number(animation.effect!.getTiming().duration) / 2;
  });
  await page.locator('.rail-copy').first().getByText('География', { exact: true }).click();
  await expect(page).toHaveURL(/subjectId=9/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Выберите свой предмет' })).toBeVisible();

  const background = page.locator('.ambient-background svg');
  const before = await background.evaluate((node) => getComputedStyle(node).transform);

  await page.evaluate(() => window.scrollBy(0, 600));
  await expect
    .poll(() => background.evaluate((node) => getComputedStyle(node).transform))
    .not.toBe(before);
  await page.screenshot({
    path: test.info().outputPath('ambient-desktop.png'),
    fullPage: true,
  });
});

test('subject rail respects reduced motion and long names fit on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const rail = await installRail(page);
  const viewport = page.locator('.rail-viewport');
  const initial = await viewport.evaluate((node) => node.scrollLeft);

  await page.waitForTimeout(400);
  expect(await viewport.evaluate((node) => node.scrollLeft)).toBe(initial);
  await expect(page.getByRole('button', { name: 'Остановить автопрокрутку' })).toHaveCount(0);

  const text = rail.getByText('Программирование', { exact: true });

  expect(await text.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);

  const link = rail.getByRole('link', {
    name: 'Программирование',
    exact: true,
  });

  expect(await link.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Листать вперёд', exact: true }).click();
  expect(await viewport.evaluate((node) => node.scrollLeft)).toBeGreaterThan(initial);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('ambient-mobile.png'),
    fullPage: true,
  });
});
