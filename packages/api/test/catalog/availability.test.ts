import { describe, expect, it } from 'vitest';
import { checkExternalLink } from '../../src/catalog/availability.js';
import type { Fetch } from '../../src/upstream/strapi.js';

const HOSTUJE_ID = '5704525950b2c5adef922e23f55668c4';
/** The shape of hostuje.net's answer for a removed file: HTTP 200, ISO-8859-2, a 404 banner. */
const HOSTUJE_MISSING_PAGE = Buffer.from(
  '<html><head><title>Darmowy hosting plik\xf3w - Hostuje.net</title></head><body>' +
    '<h1 class="masthead-subtitle"><i class="fa fa-undo"></i> 404 Nie odnaleziono pliku</h1></body></html>',
  'latin1',
);
const HOSTUJE_FILE_PAGE = Buffer.from(
  '<html><body><h1 class="masthead-subtitle">Pobieranie pliku <i></i> WodyNilu.rar</h1></body></html>',
  'latin1',
);
/** Cloudflare's managed challenge, as moddb.com answers a client without a browser. */
const CHALLENGE_PAGE = '<!DOCTYPE html><html><head><title>Just a moment...</title></head></html>';

type Route = (url: URL) => Response;

/** A fetch answering by host and path, recording every URL asked for. */
function hosts(routes: Readonly<Record<string, Route>>): { fetch: Fetch; requests: string[] } {
  const requests: string[] = [];
  const fetch: Fetch = async (url, init) => {
    requests.push(url);
    expect(init?.redirect).toBe('manual');
    const parsed = new URL(url);
    const route = routes[`${parsed.protocol}//${parsed.host}${parsed.pathname}`];
    if (route === undefined) throw new TypeError(`fetch failed: ${url}`);
    return route(parsed);
  };
  return { fetch, requests };
}

const redirect =
  (location: string): Route =>
  () =>
    new Response(null, { status: 302, headers: { location } });

describe('checkExternalLink', () => {
  it('tells a deleted file from a blocked check, a host that did not answer and a live page', async () => {
    const { fetch } = hosts({
      'http://hostuje.net/file.php': (url) => redirect(`https://hostuje.net/file.php${url.search}`)(url),
      'https://hostuje.net/file.php': (url) =>
        new Response(url.searchParams.get('id') === HOSTUJE_ID ? HOSTUJE_MISSING_PAGE : HOSTUJE_FILE_PAGE, {
          headers: { 'content-type': 'text/html; charset=ISO-8859-2' },
        }),
      'https://drive.google.com/file/d/gone/view': () => new Response('Not Found', { status: 404 }),
      'https://drive.google.com/file/d/private/view': redirect('https://accounts.google.com/ServiceLogin'),
      'https://www.mediafire.com/file/gone/map.rar/file': redirect('/error.php?errno=320&origin=download'),
      'https://www.mediafire.com/error.php': () => new Response('error', { status: 404 }),
      'https://www.moddb.com/games/8th-wonder-of-the-world/addons/kalos': () =>
        new Response(CHALLENGE_PAGE, { status: 403, headers: { 'cf-mitigated': 'challenge' } }),
      'https://www.moddb.com/games/8th-wonder-of-the-world/addons/busy': () =>
        new Response('Service Unavailable', { status: 503 }),
    });
    const cases: readonly (readonly [string, string])[] = [
      [`http://hostuje.net/file.php?id=${HOSTUJE_ID}`, 'missing'],
      ['http://hostuje.net/file.php?id=5a845d48fa769699793bab8567a985ea', 'reachable'],
      ['https://drive.google.com/file/d/gone/view', 'missing'],
      ['https://drive.google.com/file/d/private/view', 'blocked'],
      ['https://www.mediafire.com/file/gone/map.rar/file', 'missing'],
      ['https://www.moddb.com/games/8th-wonder-of-the-world/addons/kalos', 'blocked'],
      ['https://www.moddb.com/games/8th-wonder-of-the-world/addons/busy', 'unreachable'],
      ['https://www.moddb.com/games/8th-wonder-of-the-world/addons/offline', 'unreachable'],
    ];
    for (const [url, state] of cases)
      expect([url, await checkExternalLink(fetch, url)]).toEqual([url, state]);
  });

  it('stops at a redirect loop instead of following it', async () => {
    const { fetch, requests } = hosts({
      'https://hostuje.net/file.php': redirect('https://hostuje.net/file.php'),
    });
    expect(await checkExternalLink(fetch, 'https://hostuje.net/file.php?id=1')).toBe('unreachable');
    expect(requests.length).toBeLessThan(10);
  });
});
