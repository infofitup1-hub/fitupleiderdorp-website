import test from "node:test";
import assert from "node:assert/strict";
import { toRecord, summarize, page, csv } from "./jeugd.mjs";

const make = (id, data) => toRecord({ id, created_at: `2026-12-0${id}T10:00:00Z`, data: {
  kind_voornaam: "Kind" + id, kind_leeftijd: "7", telefoon: "060000000" + id, sport: "Boksen",
  eerste_keuze: "Dinsdag 15.45–16.30", aanmelding: "Proefles", ...data } });

test("telt eerste keuze, houdt alternatieven apart, slaat dubbel en test over", () => {
  const s = summarize([
    make(1, { alternatief: ["Zaterdag 11.00–11.45", "Vrijdag (tijd in overleg)"] }),
    make(2, { kind_voornaam: "Kind1", telefoon: "06 0000 0001", aanmelding: "Vaste plek", alternatief: "Zaterdag 11.00–11.45" }),
    make(3, { kind_leeftijd: "13", sport: "Beide" }),
    make(4, { kind_voornaam: "TEST Sam" }),
  ]);
  assert.equal(s.real.length, 2);
  assert.equal(s.tests.length, 1);
  assert.deepEqual(s.first[0], ["6 t/m 8", "Dinsdag 15.45–16.30", { Boksen: 1, Kickboksen: 0, Beide: 0, totaal: 1, Proefles: 0, "Vaste plek": 1 }]);
  assert.equal(s.first[1][0], "12 t/m 14");
  assert.deepEqual(s.alternative, [["6 t/m 8", "Zaterdag 11.00–11.45", 1]]);
});

test("escapet HTML en neutraliseert CSV-formules", () => {
  const records = [make(1, { kind_voornaam: "<script>x</script>", ouder_naam: "=1+1" })];
  assert.ok(!page(records, "?x").includes("<script>x"));
  assert.ok(csv(records).includes(`"'=1+1"`));
});
