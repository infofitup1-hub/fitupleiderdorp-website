// Overzicht jeugdaanmeldingen: GET /jeugd-overzicht/?access=<token> (&format=csv).
// Hier staat alleen de SHA-256-hash van het token; env var JEUGD_VIEW_TOKEN_SHA256 overschrijft die.
import { createHash, timingSafeEqual } from "node:crypto";
import { store, page, csv } from "../lib/jeugd.mjs";

const TOKEN_SHA256 = "0ac75c800b9ef977ec8806b0a38482a926c9382d9e19b9721af818cf5f021420";

const HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

function allowed(token) {
  const expected = Buffer.from(process.env.JEUGD_VIEW_TOKEN_SHA256 || TOKEN_SHA256, "hex");
  const actual = createHash("sha256").update(token).digest();
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export default async function handler(req) {
  const url = new URL(req.url);
  const token = url.searchParams.get("access") || "";
  if (!allowed(token)) return new Response("Geen toegang.", { status: 403, headers: HEADERS });
  try {
    const blobs = await store();
    const { blobs: keys } = await blobs.list();
    const records = (await Promise.all(keys.map(k => blobs.get(k.key, { type: "json" })))).filter(Boolean);
    if (url.searchParams.get("format") === "csv") {
      return new Response(csv(records), { headers: { ...HEADERS, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="jeugdaanmeldingen.csv"' } });
    }
    const csvHref = "?access=" + encodeURIComponent(token) + "&format=csv";
    return new Response(page(records, csvHref), { headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" } });
  } catch (error) {
    console.error(JSON.stringify({ ev: "jeugd_overzicht_fout", message: String(error?.message) }));
    return new Response("Overzicht tijdelijk niet beschikbaar.", { status: 502, headers: HEADERS });
  }
}

export const config = { path: ["/jeugd-overzicht", "/jeugd-overzicht/"] };
