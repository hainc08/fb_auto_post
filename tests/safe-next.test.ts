import { describe, expect, it } from 'vitest';
import { safeNext } from '../client/src/lib/safe-next';

describe('safeNext', () => {
  it('keeps a path of this app', () => {
    expect(safeNext('/posts?status=READY')).toBe('/posts?status=READY');
  });
  it.each([null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com'])('%j goes home', (next) => {
    expect(safeNext(next)).toBe('/');
  });
});
