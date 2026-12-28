// Lead -> intake -> lid, uit Virtuagym V3. De uitvoer bevat uitsluitend aantallen: geen namen,
// adressen, nummers of id's van leads en leden.
import {pathToFileURL} from 'node:url';
import {createClient} from './virtuagym-v3.mjs';
const DAY = 864e5;
// Vast begin: vanaf september 2026 staan leads en intakes in Virtuagym.
export const SINCE = Date.UTC(2026, 7, 31, 22);
const mail = v => String(v ?? '').trim().toLowerCase();
const isIntake = e => /intake|kennismaking/i.test(e.activity?.activity_name || e.title || '');
const people = e => [...(e.guests ?? []), ...(e.participants ?? [])];
const converted = l => Boolean(l.converted_to_member_id) && String(l.converted_to_member_id) !== '0';

export function funnel({leads, events, cancelled = [], now = Date.now()}) {
  // Dubbele leads tellen als één persoon, op e-mailadres; zonder adres telt het lead-id.
  const persons = new Map();
  for (const l of leads) {
    if (String(l.deleted) === '1') continue;
    const key = mail(l.email) || 'id:' + l.lead_id;
    persons.set(key, [...(persons.get(key) ?? []), l]);
  }
  const all = [...persons.values()], first = ls => Math.min(...ls.map(l => Number(l.timestamp_created) * 1000));
  const slots = events.filter(e => isIntake(e) && !e.deleted)
    .flatMap(e => people(e).filter(p => !p.deleted).map(p => ({key: mail(p.email), at: e.datetime_start, end: e.datetime_end, staff: e.staff?.staff_name || null, presence: p.presence === true || e.participants_presence_confirmed === true})));
  const past = slots.filter(s => s.end < now && s.at >= SINCE), future = slots.filter(s => s.end >= now);
  const byKey = new Map();
  for (const s of slots) if (s.key) byKey.set(s.key, [...(byKey.get(s.key) ?? []), s]);
  // Conversie alleen over personen met een intake in het verleden én een lead in Virtuagym.
  const had = [...persons].filter(([k]) => byKey.get(k)?.some(s => s.end < now));
  const stale = had.filter(([k, ls]) => ls.every(l => String(l.status_id) === '4' && !converted(l)) && !byKey.get(k).some(s => s.end >= now));
  const staff = {};
  for (const s of past) staff[s.staff ?? 'Geen trainer'] = (staff[s.staff ?? 'Geen trainer'] ?? 0) + 1;
  return {
    leads: {totaal: all.length, dagen30: all.filter(ls => first(ls) >= now - 30 * DAY).length, dubbel: [...persons.values()].reduce((n, ls) => n + ls.length - 1, 0), zonderEigenaar: all.filter(ls => ls.every(l => !l.owner_id || String(l.owner_id) === '0')).length, lid: all.filter(ls => ls.some(converted)).length},
    intakes: {geweest: past.length, dagen30: past.filter(s => s.at >= now - 30 * DAY).length, gepland: future.length, aanwezigheidVastgelegd: past.filter(s => s.presence).length, geannuleerd: cancelled.filter(e => isIntake(e) && e.deleted === true && e.datetime_start >= SINCE).reduce((n, e) => n + people(e).length, 0), perTrainer: staff},
    conversie: {metIntake: had.length, lid: had.filter(([, ls]) => ls.some(converted)).length},
    opvolgen: stale.length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const client = createClient({clientSecret: process.env.VIRTUAGYM_V3_CLIENT_SECRET}), now = Date.now(), range = {start: SINCE, end: now + 45 * DAY};
    const [leads, events, cancelled] = await Promise.all([client.leads(), client.events(range), client.events({...range, deleted: true})]);
    console.log(JSON.stringify({gemeten: new Date(now).toISOString(), aanvragen: client.requests, ...funnel({leads, events, cancelled, now})}, null, 1));
  } catch (e) { console.error('Virtuagym-meting mislukt: ' + (e.category ?? 'onverwacht')); process.exitCode = 1; }
}
