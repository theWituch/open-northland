import type { CatalogLinkCheck, CatalogLinkState } from '@open-northland/data';
import { readCappedBody } from '../upstream/body.js';
import type { Fetch } from '../upstream/strapi.js';
import type { NormalizedRecord } from './normalize.js';
import type { Log } from './thumbnails.js';

/** The file hosts the catalogue links to whose pages the sync checks. Author-supplied URLs on any
 *  other host are never requested, so a record cannot point the server at an internal address. */
const CHECKED_HOSTS: ReadonlySet<string> = new Set([
  'hostuje.net',
  'www.moddb.com',
  'moddb.com',
  'drive.google.com',
  'www.mediafire.com',
  'mediafire.com',
]);

/** A host that answers a deleted file with HTTP 200 and this text in its page. hostuje.net: observed
 *  on its file page for a removed id ("404 Nie odnaleziono pliku", ISO-8859-2, the text ASCII). */
const MISSING_PAGE_TEXT: ReadonlyMap<string, string> = new Map([['hostuje.net', 'Nie odnaleziono pliku']]);

/** hostuje.net sends http to https, MediaFire a deleted file to its error page: one or two hops. */
const MAX_REDIRECTS = 3;
const CHECK_TIMEOUT_MS = 15_000;
/** Enough for a file page's head and banner, where a host's missing-file text sits. */
const MAX_PAGE_BYTES = 256 * 1024;
/** Pages checked at once. Each page is requested once per sync, plus its redirects. */
const CHECK_CONCURRENCY = 4;

const HTTP_GONE = [404, 410];
const HTTP_REFUSED = [401, 403, 429];

function checkedUrl(text: string): URL | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username !== '' || url.password !== '') return null;
  return CHECKED_HOSTS.has(url.hostname) ? url : null;
}

/** Whether the sync checks this external page at all. */
export function isCheckedLink(url: string): boolean {
  return checkedUrl(url) !== null;
}

async function pageSaysMissing(response: Response, host: string): Promise<boolean> {
  const marker = MISSING_PAGE_TEXT.get(host);
  if (marker === undefined) {
    await response.body?.cancel().catch(() => undefined);
    return false;
  }
  try {
    return new TextDecoder('latin1').decode(await readCappedBody(response, MAX_PAGE_BYTES)).includes(marker);
  } catch {
    // A page larger than any missing-file page the host serves is a file page.
    return false;
  }
}

/** One page's state, following redirects only between checked hosts. One request chain, no retry:
 *  the next sync checks again. */
export async function checkExternalLink(
  fetch: Fetch,
  pageUrl: string,
  signal?: AbortSignal,
): Promise<CatalogLinkState> {
  const first = checkedUrl(pageUrl);
  if (first === null) throw new Error(`not a checked host: ${pageUrl}`);
  let url: URL = first;
  const timeout = AbortSignal.timeout(CHECK_TIMEOUT_MS);
  const requestSignal = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(url.toString(), { redirect: 'manual', signal: requestSignal });
    } catch {
      signal?.throwIfAborted();
      return 'unreachable';
    }
    const { status } = response;
    if (status >= 300 && status < 400) {
      await response.body?.cancel().catch(() => undefined);
      const location = response.headers.get('location');
      const target = location === null ? null : URL.parse(location, url);
      const next: URL | null = target === null ? null : checkedUrl(target.toString());
      // A hop off the checked hosts is a sign-in or a challenge page: the file stays unseen.
      if (next === null) return 'blocked';
      url = next;
      continue;
    }
    if (response.headers.has('cf-mitigated') || HTTP_REFUSED.includes(status)) {
      await response.body?.cancel().catch(() => undefined);
      return 'blocked';
    }
    if (HTTP_GONE.includes(status)) {
      await response.body?.cancel().catch(() => undefined);
      return 'missing';
    }
    if (status >= 200 && status < 300)
      return (await pageSaysMissing(response, url.hostname)) ? 'missing' : 'reachable';
    await response.body?.cancel().catch(() => undefined);
    return 'unreachable';
  }
  return 'unreachable';
}

/** The records with each checked external page's state as of `now`; other records unchanged. */
export async function checkExternalLinks(
  fetch: Fetch,
  records: readonly NormalizedRecord[],
  log: Log,
  now: () => Date,
  signal?: AbortSignal,
): Promise<NormalizedRecord[]> {
  const result = [...records];
  const pending = result.flatMap((record, index) =>
    record.entry.file.kind === 'external' && isCheckedLink(record.entry.file.url) ? [index] : [],
  );
  const worker = async (): Promise<void> => {
    for (let index = pending.shift(); index !== undefined; index = pending.shift()) {
      const record = result[index];
      if (record === undefined || record.entry.file.kind !== 'external') continue;
      const { file } = record.entry;
      const state = await checkExternalLink(fetch, file.url, signal);
      const availability: CatalogLinkCheck = { state, checkedAt: now().toISOString() };
      if (state !== 'reachable')
        log('external link unavailable', { id: record.entry.id, url: file.url, state });
      result[index] = { ...record, entry: { ...record.entry, file: { ...file, availability } } };
    }
  };
  await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker));
  return result;
}
