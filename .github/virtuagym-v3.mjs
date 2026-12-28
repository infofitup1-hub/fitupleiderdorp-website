// Virtuagym V3-client (OAuth client credentials). ALLEEN LEZEN: elke andere methode dan GET wordt
// geweigerd. Fouten bevatten alleen een categorie, nooit een URL, antwoord, token of secret.
const TOKEN_URL = 'https://iam.services.virtuagym.com/auth/realms/virtuagym/protocol/openid-connect/token';
const GATEWAY = 'https://gateway.services.virtuagym.com';
const MARGIN_MS = 60_000, MAX_PAGES = 60, RETRYABLE = new Set(['network', 'rate_limited', 'server']);

export class VirtuagymError extends Error {
  constructor(category, status = 0) { super(category); this.category = category; this.status = status; }
}
const category = s => s === 429 ? 'rate_limited' : s >= 500 ? 'server' : s === 401 || s === 403 ? 'unauthorized' : s === 404 ? 'not_found' : 'rejected';

// Zonder clientSecret moet de omgeving de inloggegevens zelf toevoegen (proxy met Basic-authenticatie).
export function createClient({clubId = '104091', clientId = 'vg-club-104091', clientSecret, fetcher = fetch, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), maxRequests = 100, cacheMs = 300_000} = {}) {
  let token = null, expires = 0, pending = null, requests = 0;
  const cache = new Map();

  async function send(url, init) {
    for (let attempt = 0; ; attempt++) {
      // Eigen plafond per run, ruim onder de limiet van 500 per uur.
      if (requests >= maxRequests) throw new VirtuagymError('request_budget');
      requests++;
      let error, wait = 500 * 2 ** attempt;
      try {
        const r = await fetcher(url, {...init, redirect: 'error', signal: AbortSignal.timeout(30_000)});
        if (r.ok) {
          if (r.status === 204) return null;
          try { return await r.json(); } catch { throw new VirtuagymError('bad_json', r.status); }
        }
        error = new VirtuagymError(category(r.status), r.status);
        wait = Math.max(wait, Math.min(10_000, (Number(r.headers?.get?.('retry-after')) || 0) * 1000));
      } catch (e) { error = e instanceof VirtuagymError ? e : new VirtuagymError('network'); }
      if (!RETRYABLE.has(error.category) || attempt >= 2) throw error;
      await sleep(wait);
    }
  }
  async function accessToken() {
    if (token && now() < expires) return token;
    // Gelijktijdige aanvragen delen één tokenverzoek.
    pending ??= (async () => {
      const body = new URLSearchParams({grant_type: 'client_credentials', client_id: clientId, ...(clientSecret ? {client_secret: clientSecret} : {})});
      const r = await send(TOKEN_URL, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded', 'x-represent-club-id': clubId}, body});
      if (typeof r?.access_token !== 'string' || !Number.isFinite(r.expires_in)) throw new VirtuagymError('bad_token');
      token = r.access_token; expires = now() + Math.max(r.expires_in * 1000 - MARGIN_MS, 0);
      return token;
    })().finally(() => { pending = null; });
    return pending;
  }
  async function request(path, {method = 'GET', params = {}} = {}) {
    if (method !== 'GET') throw new VirtuagymError('read_only');
    const url = GATEWAY + path + '?' + new URLSearchParams(params), hit = cache.get(url);
    if (hit && now() < hit.until) return hit.value;
    const call = async () => send(url, {method, headers: {Authorization: 'Bearer ' + await accessToken(), Accept: 'application/json'}});
    let value;
    try { value = await call(); }
    catch (e) { if (e.status !== 401 || !token) throw e; token = null; value = await call(); }
    cache.set(url, {value, until: now() + cacheMs});
    return value;
  }
  async function leads() {
    const found = new Map(), limit = 100;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const rows = (await request(`/v3/clubs/${clubId}/leads`, {params: {page, limit}}))?.data?.leads;
      if (!Array.isArray(rows)) throw new VirtuagymError('bad_shape');
      for (const l of rows) found.set(String(l.lead_id), l);
      if (rows.length < limit) return [...found.values()];
    }
    throw new VirtuagymError('incomplete');
  }
  // Herhaalde afspraken delen hun event_id; id plus starttijd is de sleutel.
  async function events({start, end, deleted = false}) {
    const found = new Map();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const r = await request(`/private/v3/clubs/${clubId}/schedule/integration/events`, {params: {date_start: start, date_end: end, page_size: 100, page, ...(deleted ? {deleted: 'true'} : {})}});
      const rows = r === null ? [] : r?.data?.events;
      if (!Array.isArray(rows)) throw new VirtuagymError('bad_shape');
      for (const e of rows) found.set(e.event_id + '|' + e.datetime_start, e);
      if (!rows.length || page >= (r?.data?.total_pages ?? page)) return [...found.values()];
    }
    throw new VirtuagymError('incomplete');
  }
  return {request, leads, events, get requests() { return requests; }};
}
