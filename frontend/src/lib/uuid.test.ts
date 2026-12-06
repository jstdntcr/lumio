import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from './uuid';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('UUID generation', () => {
  it('uses the native method when available', () => {
    const value = 'd889b5ec-382a-4b6a-9c2a-726d89a9e472';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(value);
    expect(randomUUID()).toBe(value);
  });

  it('generates distinct UUID v4 identifiers without the secure-context method', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const values = Array.from({ length: 20 }, randomUUID);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(value).toMatch(
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
      );
    }
  });
});
