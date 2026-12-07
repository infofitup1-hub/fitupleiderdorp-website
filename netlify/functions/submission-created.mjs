// Draait automatisch na elke geverifieerde Netlify-formulierinzending. Alleen jeugdaanmeldingen
// worden bewaard voor het overzicht; andere formulieren blijven ongemoeid.
import { FORM, store, toRecord } from "../lib/jeugd.mjs";

export default async function handler(req) {
  const { payload } = await req.json();
  if (payload?.form_name !== FORM || !payload.id) return new Response("genegeerd");
  const record = toRecord(payload);
  await (await store()).setJSON(record.id, record);
  console.log(JSON.stringify({ ev: "jeugd_opgeslagen", id: record.id }));
  return new Response("ok");
}
