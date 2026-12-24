/**
 * Where to go after login: only paths of this app (no open redirect).
 * Browsers read "\" as "/" and drop tabs and line breaks, so "/\evil.com" and "/<tab>/evil.com" would leave the site.
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/';
  const unsafe = [...next].some((c) => c === '\\' || c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
  return unsafe ? '/' : next;
}
