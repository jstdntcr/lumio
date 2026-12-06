import { formatDate } from '@/i18n/dates';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const displayName = (user: { name: string | null; email: string }) =>
  user.name || user.email.split('@')[0];

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

export function dateTime(value: string) {
  return formatDate(value, 'datetime');
}

export function safeExternalUrl(value: string) {
  try {
    const url = new URL(value);

    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function safeAvatarUrl(value: string) {
  return /^\/api\/avatars\/[1-9]\d*-[-a-f0-9]{36}\.webp$/.test(value)
    ? value
    : safeExternalUrl(value);
}
