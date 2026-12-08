/** Exact origins permitted for automatic catalogue downloads. The configured origin also permits
 *  an explicitly selected offline mirror, including its scheme and port. */
const CATALOG_ORIGINS: ReadonlySet<string> = new Set([
  'https://culturesnation.pl',
  'https://www.culturesnation.pl',
  'https://api.culturesnation.pl',
]);

export function permittedDownloadUrl(url: URL, upstream: string): boolean {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.username !== '' || url.password !== '') return false;
  return CATALOG_ORIGINS.has(url.origin) || url.origin === new URL(upstream).origin;
}

/** Whether the upstream is the live catalogue rather than an offline mirror, whose sync must not
 *  reach other hosts. */
export function isLiveCatalog(upstream: string): boolean {
  return CATALOG_ORIGINS.has(new URL(upstream).origin);
}
