// Jeugdaanmeldingen: opslag en overzicht. Bron is het Netlify-formulier "fitup-jeugdaanmelding";
// submission-created.mjs bewaart per inzending een kopie in Blobs, jeugd-overzicht.mjs telt die.
// Voornaam kind die met "TEST" begint = testinzending: wel getoond, niet geteld.

export const FORM = "fitup-jeugdaanmelding";
export const FIELDS = ["kind_voornaam", "kind_leeftijd", "ouder_naam", "telefoon", "email", "sport", "ervaring",
  "eerste_keuze", "alternatief", "aanmelding", "beschikbaar_vanaf"];

const GROUPS = ["6 t/m 8", "9 t/m 11", "12 t/m 14"];
const SPORTS = ["Boksen", "Kickboksen", "Beide"];
const DAYS = ["Dinsdag", "Zaterdag", "Vrijdag", "Maandag", "Ander"];

export async function store() {
  const { getStore, getDeployStore } = await import("@netlify/blobs");
  // Productiedata blijft gescheiden van previews/branch-deploys.
  if (globalThis.Netlify?.context?.deploy?.context === "production") {
    return getStore({ name: "jeugdaanmeldingen", consistency: "strong" });
  }
  return getDeployStore("jeugdaanmeldingen");
}

export function toRecord(payload) {
  const data = payload?.data || {};
  const record = { id: String(payload.id), created_at: payload.created_at || new Date().toISOString() };
  for (const field of FIELDS) {
    const value = data[field];
    record[field] = (Array.isArray(value) ? value.join(", ") : String(value ?? "")).slice(0, 300);
  }
  return record;
}

const isTest = r => /^test/i.test(r.kind_voornaam);
const group = r => GROUPS[Math.floor((Number(r.kind_leeftijd) - 6) / 3)] || "Onbekend";
const dayRank = moment => { const i = DAYS.findIndex(d => moment.startsWith(d)); return i < 0 ? DAYS.length : i; };
const byGroupThenDay = (a, b) => GROUPS.indexOf(a[0]) - GROUPS.indexOf(b[0]) || dayRank(a[1]) - dayRank(b[1]) || a[1].localeCompare(b[1]);

// Zelfde kind + zelfde telefoonnummer opnieuw ingestuurd: alleen de nieuwste telt.
export function latest(records) {
  const map = new Map();
  for (const r of [...records].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    map.set(r.kind_voornaam.trim().toLowerCase() + "|" + r.telefoon.replace(/\D/g, ""), r);
  }
  return [...map.values()];
}

export function summarize(records) {
  const real = latest(records).filter(r => !isTest(r));
  const first = new Map(), alternative = new Map(), ages = new Map();
  for (const r of real) {
    const key = group(r) + "|" + r.eerste_keuze;
    const row = first.get(key) || { Boksen: 0, Kickboksen: 0, Beide: 0, totaal: 0, Proefles: 0, "Vaste plek": 0 };
    if (SPORTS.includes(r.sport)) row[r.sport]++;
    if (r.aanmelding in row) row[r.aanmelding]++;
    row.totaal++;
    first.set(key, row);

    const ageKey = Number(r.kind_leeftijd);
    const age = ages.get(ageKey) || { Boksen: 0, Kickboksen: 0, Beide: 0, totaal: 0 };
    if (SPORTS.includes(r.sport)) age[r.sport]++;
    age.totaal++;
    ages.set(ageKey, age);

    for (const moment of r.alternatief.split(",").map(s => s.trim()).filter(Boolean)) {
      const k = group(r) + "|" + moment;
      alternative.set(k, (alternative.get(k) || 0) + 1);
    }
  }
  const rows = map => [...map].map(([key, value]) => [...key.split("|"), value]).sort(byGroupThenDay);
  return {
    real,
    tests: latest(records).filter(isTest),
    first: rows(first),
    alternative: rows(alternative),
    ages: [...ages].sort((a, b) => a[0] - b[0]),
  };
}

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function csv(records) {
  const cell = v => '"' + String(v ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
  const columns = ["created_at", ...FIELDS];
  return "﻿" + [columns, ...latest(records).map(r => columns.map(c => r[c]))].map(row => row.map(cell).join(";")).join("\r\n");
}

function table(head, rows, empty = "Nog geen aanmeldingen.") {
  if (!rows.length) return `<p>${empty}</p>`;
  return `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>` +
    rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>";
}

const date = iso => new Date(iso).toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short" });

const people = list => table(
  ["Kind", "Leeftijd", "Sport", "Eerste keuze", "Ook mogelijk", "Vanaf", "Ervaring", "Ouder", "Mobiel", "E-mail", "Binnen"],
  list.map(r => [r.kind_voornaam, r.kind_leeftijd, r.sport, r.eerste_keuze, r.alternatief || "–", r.beschikbaar_vanaf,
    r.ervaring, r.ouder_naam, r.telefoon, r.email, date(r.created_at)]),
  "Niemand.");

export function page(records, csvHref) {
  const s = summarize(records);
  const trial = s.real.filter(r => r.aanmelding === "Proefles");
  const fixed = s.real.filter(r => r.aanmelding === "Vaste plek");
  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Jeugdaanmeldingen | Fit Up</title><style>
body{margin:0;background:#F4F5F1;color:#121512;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1100px;margin:auto;padding:24px 16px 60px}h1{margin:0 0 6px;font-size:28px}h2{font-size:20px;margin:32px 0 10px}
.scroll{overflow-x:auto;background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:10px}table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:9px 12px;border-bottom:1px solid rgba(0,0,0,.08);white-space:nowrap}th{background:#ECEEE8}
a{color:#4a5900;font-weight:700}p{color:#606660}</style></head><body><main>
<h1>Jeugdaanmeldingen</h1>
<p><strong>${s.real.length}</strong> kinderen · ${trial.length} proefles · ${fixed.length} vaste plek · <a href="${esc(csvHref)}">Download CSV</a></p>
<h2>Eerste voorkeur per leeftijdsgroep</h2>
${table(["Leeftijd", "Eerste keuze", "Boksen", "Kickboksen", "Beide", "Totaal", "Proefles", "Vaste plek"],
  s.first.map(([g, m, v]) => [g, m, v.Boksen, v.Kickboksen, v.Beide, v.totaal, v.Proefles, v["Vaste plek"]]))}
<h2>Per leeftijd</h2>
${table(["Leeftijd", "Boksen", "Kickboksen", "Beide", "Totaal"], s.ages.map(([a, v]) => [a + " jaar", v.Boksen, v.Kickboksen, v.Beide, v.totaal]))}
<h2>Alternatieve momenten (niet meegeteld hierboven)</h2>
${table(["Leeftijd", "Moment", "Aantal"], s.alternative, "Geen alternatieven opgegeven.")}
<h2>Wil een proefles (${trial.length})</h2>
${people(trial)}
<h2>Wil een vaste plek (${fixed.length})</h2>
${people(fixed)}
${s.tests.length ? `<h2>Testinzendingen, niet meegeteld (${s.tests.length})</h2>${people(s.tests)}` : ""}
<p>Dubbele inzendingen van hetzelfde kind met hetzelfde nummer tellen één keer. Deze link geeft toegang tot persoonsgegevens: niet doorsturen aan ouders.</p>
</main></body></html>`;
}
