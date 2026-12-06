import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeTheme, initializeTheme, readTheme, useTheme } from './theme';

let media: EventTarget & { matches: boolean };
let dispose: (() => void) | undefined;

beforeEach(() => {
  localStorage.clear();
  media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media)
  );
  document.head.innerHTML = '<meta name="theme-color" content="#f5ead8">';
  dispose = initializeTheme();
});

afterEach(() => {
  dispose?.();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('dark');
});

describe('display theme', () => {
  it('applies and persists explicit theme and browser surface color', () => {
    changeTheme('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#1b1815'
    );
    expect(localStorage.getItem('lumio_theme')).toBe('dark');
    expect(useTheme.getState().resolvedTheme).toBe('dark');
    changeTheme('light');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('follows OS changes only in system mode', () => {
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    expect(useTheme.getState().resolvedTheme).toBe('dark');
    changeTheme('light');
    media.dispatchEvent(new Event('change'));
    expect(useTheme.getState().resolvedTheme).toBe('light');
    changeTheme('system');
    expect(useTheme.getState().resolvedTheme).toBe('dark');
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    expect(useTheme.getState().resolvedTheme).toBe('light');
  });

  it('adopts changes from another tab and resets to system when storage is cleared', () => {
    localStorage.setItem('lumio_theme', 'dark');
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'lumio_theme', storageArea: localStorage })
    );
    expect(document.documentElement).toHaveClass('dark');
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }));
    expect(useTheme.getState().theme).toBe('system');
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('still applies a theme when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    expect(readTheme()).toBe('system');
    expect(() => changeTheme('dark')).not.toThrow();
    expect(document.documentElement).toHaveClass('dark');
  });

  it('ignores invalid stored values and removes event listeners on disposal', () => {
    localStorage.setItem('lumio_theme', 'unknown');
    expect(readTheme()).toBe('system');
    dispose?.();
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    expect(useTheme.getState().resolvedTheme).toBe('light');
  });
});
