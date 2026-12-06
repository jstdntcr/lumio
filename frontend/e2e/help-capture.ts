import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { install, ready } from './fixtures/polish';
import type { Role } from '../src/api/types';

const pages: { key: string; role: Role; path: string }[] = [
  { key: 'booking', role: 'student', path: '/tutors/1' },
  { key: 'schedule', role: 'student', path: '/dashboard' },
  { key: 'profile', role: 'student', path: '/profile' },
  { key: 'tutor', role: 'tutor', path: '/bookings' },
  { key: 'parent', role: 'parent', path: '/dashboard' },
  { key: 'admin', role: 'admin', path: '/admin' },
  { key: 'call', role: 'tutor', path: '/lessons/42' },
];

for (const locale of ['ru', 'en', 'be'])
  for (const guide of pages) {
    test(`capture ${guide.key} ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 960 });
      await page.clock.setFixedTime(new Date('2026-12-01T09:00:00Z'));
      await install(page, guide.role, locale);
      await page.addInitScript((locale) => {
        localStorage.setItem('lumio_locale', locale);
        localStorage.setItem('lumio_theme', 'light');
      }, locale);
      await page.route(
        (url) => url.pathname === '/api/bookings',
        (route) =>
          route.fulfill({
            json: [
              {
                id: 31,
                tutorId: 1,
                studentId: 1,
                subjectId: 1,
                status: 'pending',
                lessonId: null,
                requestedAt: '2026-12-03T12:00:00Z',
                message: 'Хочу подготовиться к экзамену.',
                tutor: { id: 1, name: 'Анна Петрова' },
                student: { id: 1, name: 'Анна' },
                subject: { id: 1, name: 'Математика' },
              },
            ],
          })
      );
      await ready(page, guide.path);
      if (guide.key === 'booking') {
        await page
          .getByRole('button', {
            name:
              locale === 'ru' ? 'Записаться' : locale === 'en' ? 'Request a lesson' : 'Запісацца',
            exact: true,
          })
          .click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.locator('#booking-time-date').fill('2026-12-03');
        await page.locator('#booking-time-clock').fill('15:00');
        await page
          .locator('#booking-message')
          .fill(
            locale === 'ru'
              ? 'Подготовка к экзамену'
              : locale === 'en'
                ? 'Exam preparation'
                : 'Падрыхтоўка да экзамену'
          );
      }
      await page.evaluate(() => document.fonts.ready);
      await mkdir('public/help', { recursive: true });
      await page.screenshot({
        path: `public/help/${guide.key}-${locale}.png`,
        fullPage: guide.key !== 'booking',
      });
    });
  }
