import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from './virtuagym-v3.mjs';
import {funnel} from './virtuagym-funnel.mjs';
const res = (body, status = 200, headers = {}) => new Response(status === 204 ? null : JSON.stringify(body), {status, headers});
const tok = () => res({access_token: 'T', expires_in: 1800});
const setup = (handler, opts = {}) => {
  const calls = [];
  const client = createClient({clientSecret: 'GEHEIM', sleep: async () => {}, fetcher: async (url, init) => { calls.push({url: String(url), init}); return String(url).includes('/token') ? tok() : handler(String(url), calls); }, ...opts});
  return {client, calls, tokens: () => calls.filter(c => c.url.includes('/token')).length};
};
const page = rows => res({data: {leads: rows}});

test('schrijven wordt geweigerd zonder netwerkverkeer', async () => {
  const {client, calls} = setup(() => page([]));
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) await assert.rejects(client.request('/x', {method}), {category: 'read_only'});
  assert.equal(calls.length, 0);
});
test('token wordt gedeeld en pas vlak voor verloop vernieuwd', async () => {
  let t = 0; const s = setup(() => page([]), {now: () => t, cacheMs: 0});
  await Promise.all([s.client.leads(), s.client.leads()]); assert.equal(s.tokens(), 1);
  t = 1739_000; await s.client.leads(); assert.equal(s.tokens(), 1);
  t = 1741_000; await s.client.leads(); assert.equal(s.tokens(), 2);
});
test('401 vernieuwt het token precies één keer', async () => {
  let n = 0; const ok = setup(() => ++n === 1 ? res({}, 401) : page([{lead_id: '1'}]));
  assert.equal((await ok.client.leads()).length, 1); assert.equal(ok.tokens(), 2);
  const bad = setup(() => res({}, 401)); await assert.rejects(bad.client.leads(), {category: 'unauthorized'}); assert.equal(bad.tokens(), 2);
});
test('429 en 5xx worden herhaald, 4xx niet; fouten lekken niets', async () => {
  let n = 0; const r = setup(() => ++n < 3 ? res({}, n === 1 ? 429 : 503) : page([])); await r.client.leads(); assert.equal(n, 3);
  let m = 0; const b = setup(() => { m++; return res({message: 'jan@example.com GEHEIM'}, 400); });
  await assert.rejects(b.client.leads(), e => e.category === 'rejected' && !/GEHEIM|jan@|http/.test(e.message + e.stack.split('\n')[0])); assert.equal(m, 1);
});
test('cache, aanvraagplafond en onverwachte vorm', async () => {
  const c = setup(() => page([])); await c.client.leads(); await c.client.leads(); assert.equal(c.calls.length, 2);
  const b = setup(() => page([]), {maxRequests: 1}); await assert.rejects(b.client.leads(), {category: 'request_budget'});
  const v = setup(() => res({data: {}})); await assert.rejects(v.client.leads(), {category: 'bad_shape'});
});
test('leads en afspraken: alle paginas, zonder dubbelen', async () => {
  const l = setup(u => page(u.includes('page=1&') ? Array.from({length: 100}, (_, i) => ({lead_id: i})) : [{lead_id: 99}, {lead_id: 100}]));
  assert.equal((await l.client.leads()).length, 101);
  const e = setup(u => res({data: {total_pages: 2, events: /[?&]page=1(&|$)/.test(u) ? [{event_id: 'a', datetime_start: 1}, {event_id: 'a', datetime_start: 2}] : [{event_id: 'a', datetime_start: 2}, {event_id: 'b', datetime_start: 3}]}}));
  assert.equal((await e.client.events({start: 0, end: 9})).length, 3);
});
test('funnel telt personen en geeft geen persoonsgegevens terug', () => {
  const now = Date.UTC(2026, 11, 28), D = 864e5, s = x => String((now - x * D) / 1000);
  const lead = (lead_id, email, d, status_id, c = '0') => ({lead_id, email, timestamp_created: s(d), status_id, converted_to_member_id: c, owner_id: '0', deleted: '0'});
  const ev = (d, email, extra = {}) => ({event_id: email, datetime_start: now - d * D, datetime_end: now - d * D + 36e5, activity: {activity_name: 'Intake / Kennismaking'}, staff: {staff_name: 'Coach'}, guests: [{email, presence: false}], deleted: false, ...extra});
  const out = funnel({now, leads: [lead('1', 'Jan@x.nl', 5, '4'), lead('2', 'jan@x.nl ', 50, '4'), lead('3', 'b@x.nl', 10, '12', '77'), lead('4', 'c@x.nl', 3, '4'), lead('5', 'd@x.nl', 3, '4')],
    events: [ev(4, 'jan@x.nl'), ev(8, 'b@x.nl'), ev(-3, 'c@x.nl'), ev(6, 'z@x.nl', {activity: {activity_name: 'HIIT'}})], cancelled: [ev(9, 'q@x.nl', {deleted: true}), ev(9, 'r@x.nl')]});
  assert.deepEqual(out.leads, {totaal: 4, dagen30: 3, dubbel: 1, zonderEigenaar: 4, lid: 1});
  assert.deepEqual(out.intakes, {geweest: 2, dagen30: 2, gepland: 1, aanwezigheidVastgelegd: 0, geannuleerd: 1, perTrainer: {Coach: 2}});
  assert.deepEqual(out.conversie, {metIntake: 2, lid: 1}); assert.equal(out.opvolgen, 1);
  assert.doesNotMatch(JSON.stringify(out), /x\.nl|77/);
});
