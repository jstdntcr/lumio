import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { chooseOption } from './controls';

import { install, ready } from './fixtures/polish';
import type { Role } from '../src/api/types';

test('theme initializes before React, follows system and persists across tabs and reloads', async ({
  page,
  context,
}) => {
  await install(page);
  await page.addInitScript(() => localStorage.setItem('lumio_theme', 'dark'));
  await page.route('**/src/main.tsx', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1b1815');
  await page.unroute('**/src/main.tsx');
  await ready(page, '/');
  const control = page.getByRole('banner').getByRole('combobox', { name: 'Тема', exact: true });
  await chooseOption(control, 'system');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await chooseOption(control, 'light');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  const other = await context.newPage();
  await install(other);
  await ready(other, '/login');
  await expect(other.locator('html')).not.toHaveClass(/dark/);
  await chooseOption(
    other.getByRole('banner').getByRole('combobox', { name: 'Тема', exact: true }),
    'dark'
  );
  await expect(page.locator('html')).toHaveClass(/dark/);
  await other.reload();
  await expect(
    other.getByRole('banner').getByRole('combobox', { name: 'Тема', exact: true })
  ).toHaveAttribute('data-value', 'dark');
});

test('theme selector and skip link work with keyboard in all languages', async ({ page }) => {
  await install(page);
  await ready(page, '/login');
  await page.locator('main').focus();
  await page.keyboard.press('Shift+Tab');
  await page.getByRole('link', { name: 'Перейти к содержимому' }).focus();
  await expect(page.getByRole('link', { name: 'Перейти к содержимому' })).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  const banner = page.getByRole('banner');
  const theme = banner.getByRole('combobox', { name: 'Тема', exact: true });
  await theme.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Как в системе', exact: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.getByRole('option', { name: 'Тёмная', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(theme).toBeFocused();
  await theme.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await theme.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await chooseOption(banner.getByRole('combobox', { name: 'Язык', exact: true }), 'en');
  await expect(banner.getByRole('combobox', { name: 'Theme', exact: true })).toContainText('Dark');
  await chooseOption(banner.getByRole('combobox', { name: 'Language', exact: true }), 'be');
  await expect(banner.getByRole('combobox', { name: 'Тэма', exact: true })).toContainText('Цёмная');
});

test('form skeleton completes, empty bookings offer navigation and filter reset', async ({
  page,
}) => {
  await install(page, 'student');
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/profile', async (route) => {
    await pending;
    await route.fallback();
  });
  await page.goto('/profile');
  await expect(page.locator('main h1')).toHaveText('Профиль');
  await expect(page.locator('main [aria-busy="true"]')).toBeVisible();
  expect(
    await page
      .locator('main .animate-pulse')
      .first()
      .evaluate((element) => getComputedStyle(element).animationIterationCount)
  ).toBe('1');
  release();
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  await page.goto('/bookings');
  await expect(page.locator('main').getByRole('link', { name: 'Найти репетитора' })).toBeVisible();
  await chooseOption(page.locator('main').getByRole('combobox'), 'pending');
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(page.locator('main').getByRole('combobox')).toHaveAttribute('data-value', '');
});

const surfaces: { name: string; role?: Role; paths: string[] }[] = [
  { name: 'public', paths: ['/', '/tutors', '/tutors/1', '/login', '/register'] },
  {
    name: 'student',
    role: 'student',
    paths: ['/dashboard', '/profile', '/lessons', '/lessons/42', '/bookings', '/materials'],
  },
  { name: 'tutor', role: 'tutor', paths: ['/dashboard', '/profile'] },
  { name: 'parent', role: 'parent', paths: ['/dashboard', '/profile'] },
  {
    name: 'admin',
    role: 'admin',
    paths: ['/admin', '/admin/users', '/admin/subjects', '/admin/lessons'],
  },
];

for (const surface of surfaces) {
  for (const theme of ['light', 'dark']) {
    test(`${surface.name} ${theme}: accessible and fits mobile, tablet and desktop`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(180000);
      await install(page, surface.role);
      await page.addInitScript((theme) => localStorage.setItem('lumio_theme', theme), theme);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const path of surface.paths) {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await ready(page, path);
        const result = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(
          result.violations,
          `${path}: ${JSON.stringify(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => ({ target: node.target, summary: node.failureSummary })) })))}`
        ).toEqual([]);
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            `${path} at ${width}px`
          ).toBe(true);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        const mobile = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(
          mobile.violations,
          `${path} mobile: ${JSON.stringify(mobile.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })))}`
        ).toEqual([]);
        if (path === '/' || path === '/profile' || path === '/admin') {
          await page.setViewportSize({ width: 1440, height: 1000 });
          await page.screenshot({
            path: testInfo.outputPath(`${path.replaceAll('/', '') || 'home'}-${theme}-desktop.png`),
            fullPage: true,
          });
          await page.setViewportSize({ width: 390, height: 844 });
          await page.screenshot({
            path: testInfo.outputPath(`${path.replaceAll('/', '') || 'home'}-${theme}-mobile.png`),
            fullPage: true,
          });
        }
      }
      expect(errors).toEqual([]);
    });
  }
}

for (const theme of ['light', 'dark']) {
  test(`${theme}: menu and dialogs retain readable colors and keyboard focus`, async ({ page }) => {
    await install(page, 'admin');
    await page.addInitScript((theme) => localStorage.setItem('lumio_theme', theme), theme);
    await ready(page, '/profile');
    const control = page.getByRole('banner').getByRole('combobox', { name: 'Тема', exact: true });
    await control.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations
    ).toEqual([]);
    await page.keyboard.press('Escape');
    const logout = page.getByRole('button', { name: 'Выйти', exact: true });
    await logout.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(logout).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = page.getByRole('button', { name: 'Открыть навигацию' });
    await menu.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await ready(page, '/admin/subjects');
    await page.getByRole('button', { name: 'Добавить предмет', exact: true }).click();
    const dialog = page.locator('[role="dialog"]');
    const icon = dialog.getByRole('combobox');
    await icon.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    expect(await dialog.evaluate((element) => !!element.closest('[inert]'))).toBe(true);
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(icon).toBeFocused();
    expect(await dialog.evaluate((element) => !!element.closest('[inert]'))).toBe(false);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[inert]')).toHaveCount(0);
  });
}
